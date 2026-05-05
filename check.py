from google import genai

# Apni NAYI wali API key yahan double quotes ke andar paste kar de
API_KEY = "AIzaSyBeF76gC6k4jFczAHy0ZZUl__m41Q6GHw8"

print("Fetching available models for your API key...")
try:
    client = genai.Client(api_key=API_KEY)
    
    # Naye SDK mein models aise list hote hain
    for model in client.models.list():
        print(model.name)
        
except Exception as e:
    print(f"Failed to fetch models: {e}")