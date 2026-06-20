import os
import json
from datetime import datetime
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from groq import Groq
import firebase_admin
from firebase_admin import credentials, firestore
import requests

# Carrega variáveis de ambiente a partir do arquivo .env localizado na raiz do projeto
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"))

app = FastAPI(title="Wallet App API", version="1.0.0")

# Habilita CORS para o frontend React
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Firebase Admin SDK ───────────────────────────────────────────────────────
db = None

def init_firebase():
    global db
    try:
        firebase_json = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")
        firebase_path = os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH")

        if firebase_json:
            print("Inicializando Firebase usando FIREBASE_SERVICE_ACCOUNT_JSON...")
            cred = credentials.Certificate(json.loads(firebase_json))
            firebase_admin.initialize_app(cred)
        elif firebase_path and os.path.exists(firebase_path):
            print(f"Inicializando Firebase usando arquivo: {firebase_path}...")
            cred = credentials.Certificate(firebase_path)
            firebase_admin.initialize_app(cred)
        else:
            print("Tentando credenciais padrão do ambiente (ADC)...")
            firebase_admin.initialize_app()

        db = firestore.client()
        print("✅ Firebase Firestore inicializado com sucesso!")
    except Exception as e:
        print(f"⚠️  Firebase Admin SDK não pôde ser inicializado: {e}")
        print("   Usando fallback via Firestore REST API.")

init_firebase()

# ─── Groq Client ──────────────────────────────────────────────────────────────
groq_key = os.getenv("groqapikey") or os.getenv("GROQ_API_KEY")
groq_client = None

if not groq_key:
    print("⚠️  Chave GROQ não encontrada nas variáveis de ambiente (.env).")
else:
    groq_client = Groq(api_key=groq_key)
    print("✅ Groq configurado com sucesso!")

# Modelos Groq em ordem de preferência (mais capaz → mais leve como fallback)
GROQ_MODELS = [
    "llama-3.3-70b-versatile",
    "llama3-70b-8192",
    "llama3-8b-8192",
    "gemma2-9b-it",
    "mixtral-8x7b-32768",
]

# ─── Schemas ──────────────────────────────────────────────────────────────────
class ExpenseRequest(BaseModel):
    texto: str
    data_referencia: str = None  # YYYY-MM-DD. Se nulo, usa data atual do servidor.

# ─── Rotas ───────────────────────────────────────────────────────────────────
@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "firebase_connected": db is not None,
        "groq_configured": groq_client is not None,
    }

@app.post("/api/despesas")
async def process_expense(req: ExpenseRequest):
    if not groq_client:
        raise HTTPException(
            status_code=500,
            detail="Chave de API do Groq não configurada. Adicione 'groqapikey=...' no arquivo .env."
        )

    ref_date = req.data_referencia or datetime.now().strftime("%Y-%m-%d")

    system_prompt = """Você é o motor de NLP do Wallet App, um controle inteligente de despesas.
Analise o texto do usuário e extraia as informações da despesa retornando EXCLUSIVAMENTE um objeto JSON válido.
NÃO inclua texto adicional, explicações ou marcações markdown. Retorne apenas o JSON."""

    user_prompt = f"""A data de referência de HOJE é: {ref_date}.

Extraia as informações da despesa abaixo e retorne um JSON com esta estrutura exata:
{{
  "valor": <número float>,
  "categoria": "<categoria>",
  "data": "<YYYY-MM-DD>",
  "descricao": "<descrição curta>"
}}

Regras:
1. "valor": número float. Converta gírias: "conto"="reais"="pila"=R$. Ex: "50 conto" → 50.0, "vinte e cinco reais" → 25.0
2. "categoria": obrigatoriamente uma dessas opções:
   - "Transporte" → Uber, táxi, ônibus, metrô, gasolina, pedágio, estacionamento
   - "Alimentação" → almoço, jantar, lanche, mercado, supermercado, café, pizza, delivery, restaurante
   - "Lazer" → cinema, show, bar, bebidas, jogos, festa, streaming, passeio
   - "Saúde" → farmácia, remédio, consulta médica, exame, dentista, academia
   - "Educação" → livros, cursos, mensalidade, material escolar
   - "Moradia" → aluguel, condomínio, luz, água, gás, internet, reforma
   - "Vestuário" → roupa, sapato, acessório
   - "Serviços" → barbearia, salão, lavanderia, assinatura de software/serviço
   - "Outros" → qualquer outro gasto
3. "data": formato YYYY-MM-DD.
   - "hoje" → {ref_date}
   - "ontem" → dia anterior a {ref_date}
   - "anteontem" → dois dias antes de {ref_date}
   - Se não mencionar data, use {ref_date}
4. "descricao": descrição limpa e curta (máx 50 chars). Sem gírias.

Texto do usuário: "{req.texto}"

Responda apenas com o JSON:"""

    # Tenta cada modelo até um funcionar
    last_error = None
    for model_name in GROQ_MODELS:
        try:
            print(f"Tentando modelo Groq: {model_name}...")
            chat_completion = groq_client.chat.completions.create(
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                model=model_name,
                temperature=0.1,  # Baixa temperatura para respostas determinísticas
                max_tokens=256,
                response_format={"type": "json_object"},  # Força JSON puro
            )

            response_text = chat_completion.choices[0].message.content.strip()
            print(f"✅ Resposta de {model_name}: {response_text}")

            # Limpeza de markdown (segurança extra)
            if response_text.startswith("```"):
                lines = response_text.splitlines()
                response_text = "\n".join(lines[1:-1])

            expense_data = json.loads(response_text)

            # Validação dos campos obrigatórios
            for field in ["valor", "categoria", "data", "descricao"]:
                if field not in expense_data:
                    raise ValueError(f"Campo obrigatório '{field}' ausente na resposta do modelo.")

            expense_data["valor"] = float(expense_data["valor"])
            expense_data["criado_em"] = datetime.now().isoformat()
            expense_data["texto_original"] = req.texto

            # ── Persistência no Firebase ──────────────────────────────────
            if db is not None:
                doc_ref = db.collection("despesas").document()
                doc_ref.set(expense_data)
                expense_data["id"] = doc_ref.id
                print(f"💾 Despesa salva via Firebase Admin SDK com ID: {doc_ref.id}")
            else:
                # Fallback: Firestore REST API (acesso público pelas regras abertas)
                project_id = os.getenv("FIREBASE_PROJECT_ID")
                api_key_fb = os.getenv("FIREBASE_API_KEY")
                if project_id and api_key_fb:
                    url = (
                        f"https://firestore.googleapis.com/v1/projects/{project_id}"
                        f"/databases/(default)/documents/despesas?key={api_key_fb}"
                    )
                    payload = {
                        "fields": {
                            "valor":         {"doubleValue": float(expense_data["valor"])},
                            "categoria":     {"stringValue": str(expense_data["categoria"])},
                            "data":          {"stringValue": str(expense_data["data"])},
                            "descricao":     {"stringValue": str(expense_data["descricao"])},
                            "criado_em":     {"stringValue": str(expense_data["criado_em"])},
                            "texto_original":{"stringValue": str(expense_data["texto_original"])},
                        }
                    }
                    res = requests.post(url, json=payload, timeout=10)
                    if res.status_code == 200:
                        doc_id = res.json().get("name", "").split("/")[-1]
                        expense_data["id"] = doc_id
                        print(f"💾 Despesa salva via REST API com ID: {doc_id}")
                    else:
                        raise Exception(f"Erro ao salvar no Firestore via REST: {res.status_code} – {res.text}")
                else:
                    expense_data["id"] = "offline"
                    expense_data["firebase_offline"] = True

            return {"sucesso": True, "dados": expense_data}

        except json.JSONDecodeError as jde:
            print(f"❌ Erro de parsing JSON no modelo {model_name}: {jde}")
            last_error = f"Resposta inválida do modelo de IA: {str(jde)}"
            continue  # Tenta próximo modelo
        except Exception as e:
            err_str = str(e)
            if "rate_limit" in err_str.lower() or "429" in err_str:
                print(f"⏳ Rate limit no modelo {model_name}. Tentando próximo...")
                last_error = f"Rate limit: {err_str[:100]}"
                continue
            else:
                # Erro inesperado – propaga direto
                print(f"❌ Erro inesperado no modelo {model_name}: {e}")
                raise HTTPException(
                    status_code=500,
                    detail=f"Erro interno no processamento: {str(e)}"
                )

    # Se todos os modelos falharam
    raise HTTPException(
        status_code=503,
        detail=f"Nenhum modelo Groq disponível no momento. Último erro: {last_error}"
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000, reload=False)
