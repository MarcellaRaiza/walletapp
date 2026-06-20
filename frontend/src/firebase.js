import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// Configurações do SDK do Firebase obtidas automaticamente para o projeto ativo despesas-35de1
const firebaseConfig = {
  apiKey: "AIzaSyCNwLcVcdiz0xhKhyT-I3mGUBMktpZodYo",
  authDomain: "despesas-35de1.firebaseapp.com",
  projectId: "despesas-35de1",
  storageBucket: "despesas-35de1.firebasestorage.app",
  messagingSenderId: "454051920078",
  appId: "1:454051920078:web:18c20e90c0d978db44789f"
};

// Inicializa o Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

export { db };
