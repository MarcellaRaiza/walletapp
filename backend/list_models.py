import os
from dotenv import load_dotenv
import google.generativeai as genai

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"))

gemini_key = os.getenv("geminiapikey") or os.getenv("GEMINI_API_KEY")
print(f"Gemini Key: {gemini_key[:10]}...")

genai.configure(api_key=gemini_key)

try:
    for m in genai.list_models():
        if 'generateContent' in m.supported_generation_methods:
            print(f"Model Name: {m.name}, Display: {m.display_name}")
except Exception as e:
    print(f"Erro ao listar modelos: {e}")
