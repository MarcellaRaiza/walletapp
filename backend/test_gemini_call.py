import os
from dotenv import load_dotenv
import google.generativeai as genai

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"))

gemini_key = os.getenv("geminiapikey") or os.getenv("GEMINI_API_KEY")
genai.configure(api_key=gemini_key)

print("Listando e testando TODOS os modelos do Gemini disponíveis...")
try:
    models_to_test = []
    for m in genai.list_models():
        if 'generateContent' in m.supported_generation_methods:
            models_to_test.append(m.name)
            
    print(f"Total de modelos encontrados: {len(models_to_test)}")
    
    for m_name in models_to_test:
        # Extrai o nome curto (remove 'models/')
        short_name = m_name.replace("models/", "")
        print(f"\nTestando: {short_name} ({m_name})")
        try:
            model = genai.GenerativeModel(short_name)
            response = model.generate_content("Oi", generation_config={"max_output_tokens": 10})
            print(f"-> SUCESSO: {response.text.strip()}")
            # Se encontrar um sucesso, podemos parar ou continuar para catalogar todos.
        except Exception as e:
            # Exibe apenas a primeira linha do erro para ficar limpo
            err_msg = str(e).split("\n")[0]
            print(f"-> FALHA: {err_msg}")
            
except Exception as e:
    print(f"Erro geral: {e}")
