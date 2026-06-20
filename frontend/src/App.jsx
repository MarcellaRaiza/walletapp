import React, { useState, useEffect } from "react";
import { 
  collection, 
  query, 
  orderBy, 
  onSnapshot 
} from "firebase/firestore";
import { db } from "./firebase";
import { 
  PieChart, 
  Pie, 
  Cell, 
  ResponsiveContainer, 
  Tooltip, 
  Legend 
} from "recharts";
import { 
  Wallet, 
  Plus, 
  Send, 
  TrendingDown, 
  Clock, 
  Sparkles,
  Car, 
  Utensils, 
  Film, 
  Activity, 
  BookOpen, 
  Home as HomeIcon, 
  Shirt, 
  Wrench, 
  HelpCircle 
} from "lucide-react";

// Mapeamento de Cores para as Categorias
const CATEGORY_COLORS = {
  "Transporte": "#60a5fa",
  "Alimentação": "#fbbf24",
  "Lazer": "#f472b6",
  "Saúde": "#f87171",
  "Educação": "#a78bfa",
  "Moradia": "#34d399",
  "Vestuário": "#22d3ee",
  "Serviços": "#fb7185",
  "Outros": "#94a3b8"
};

// Ícone correspondente para cada categoria
const getCategoryIcon = (category) => {
  switch (category) {
    case "Transporte": return <Car size={18} />;
    case "Alimentação": return <Utensils size={18} />;
    case "Lazer": return <Film size={18} />;
    case "Saúde": return <Activity size={18} />;
    case "Educação": return <BookOpen size={18} />;
    case "Moradia": return <HomeIcon size={18} />;
    case "Vestuário": return <Shirt size={18} />;
    case "Serviços": return <Wrench size={18} />;
    default: return <HelpCircle size={18} />;
  }
};

function App() {
  const [inputText, setInputText] = useState("");
  const [expenses, setExpenses] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  
  // Escutar despesas do Firebase Firestore em tempo real
  useEffect(() => {
    const q = query(collection(db, "despesas"), orderBy("criado_em", "desc"));
    
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const expensesList = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        expensesList.push({
          id: doc.id,
          valor: data.valor,
          categoria: data.categoria || "Outros",
          data: data.data,
          descricao: data.descricao || "Sem descrição",
          texto_original: data.texto_original || ""
        });
      });
      setExpenses(expensesList);
    }, (error) => {
      console.error("Erro no listener do Firestore:", error);
      setErrorMessage("Erro ao conectar em tempo real com o banco de dados.");
    });

    return () => unsubscribe();
  }, []);

  // Enviar texto natural para o backend Python (FastAPI)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    setIsLoading(true);
    setErrorMessage("");
    
    try {
      const refDate = new Date().toISOString().split("T")[0];
      const response = await fetch("http://127.0.0.1:8000/api/despesas", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          texto: inputText,
          data_referencia: refDate
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Erro ao processar despesa no servidor.");
      }

      setInputText("");
    } catch (error) {
      console.error("Erro no envio:", error);
      setErrorMessage(error.message || "Erro de conexão com o servidor de IA.");
    } finally {
      setIsLoading(false);
    }
  };

  // Sugestões para cliques rápidos
  const hints = [
    "Uber ontem R$ 35",
    "Gastei 55 reais de janta hoje",
    "Comprei uma camiseta de 120 reais no shopping",
    "200 conto de mercado dia 15/06"
  ];

  // Cálculos do Dashboard
  const totalSpent = expenses.reduce((acc, curr) => acc + curr.valor, 0);
  
  // Agrupa os gastos por categoria para o gráfico de pizza
  const chartData = Object.keys(CATEGORY_COLORS).map(cat => {
    const value = expenses
      .filter(exp => exp.categoria === cat)
      .reduce((acc, curr) => acc + curr.valor, 0);
    return { name: cat, value: parseFloat(value.toFixed(2)) };
  }).filter(item => item.value > 0);

  // Formata o valor monetário em Real (BRL)
  const formatCurrency = (value) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL"
    }).format(value);
  };

  // Formata a data (YYYY-MM-DD para DD/MM/YYYY)
  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    const [year, month, day] = dateStr.split("-");
    return `${day}/${month}/${year}`;
  };

  // Tooltip customizado para o Recharts
  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      return (
        <div style={{
          backgroundColor: "#1e293b",
          border: "1px solid rgba(255, 255, 255, 0.1)",
          borderRadius: "8px",
          padding: "0.5rem 0.75rem",
          boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.3)"
        }}>
          <p style={{ margin: 0, fontWeight: 600, color: "#f8fafc" }}>{payload[0].name}</p>
          <p style={{ margin: 0, color: "#a5b4fc" }}>{formatCurrency(payload[0].value)}</p>
        </div>
      );
    }
    return null;
  };

  return (
    <>
      {/* Top Header */}
      <header className="app-header">
        <div className="logo-container">
          <div className="logo-icon">
            <Wallet size={24} />
          </div>
          <div>
            <span className="logo-text">Wallet App</span>
            <span className="logo-badge" style={{ marginLeft: "8px" }}>AI & Realtime</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ 
              width: "8px", 
              height: "8px", 
              backgroundColor: "#10b981", 
              borderRadius: "50%" 
            }} className="pulse-glow" />
            <span style={{ fontSize: "0.85rem", color: "#94a3b8" }}>Firestore Real-time</span>
          </div>
        </div>
      </header>

      {/* Main Grid */}
      <main className="dashboard-grid">
        
        {/* Lado Esquerdo: Formulário NLP e Lista de Despesas */}
        <section style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          
          {/* Formulário NLP */}
          <div className="glass-panel pulse-glow">
            <div className="nlp-form-container">
              <h2 style={{ fontSize: "1.25rem", margin: "0 0 0.5rem 0", display: "flex", alignItems: "center", gap: "8px" }}>
                <Sparkles size={20} style={{ color: "#ec4899" }} />
                Adicionar Despesa por Voz ou Texto
              </h2>
              <p style={{ margin: "0 0 1rem 0", color: "#94a3b8", fontSize: "0.9rem" }}>
                Escreva livremente o seu gasto. A inteligência artificial identificará o valor, categoria, descrição e a data automaticamente.
              </p>
              
              <form onSubmit={handleSubmit} className="input-container">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder='Ex: "Gastei 45 conto de almoço hoje" ou "50 reais gasolina ontem"'
                  className="nlp-input"
                  disabled={isLoading}
                />
                <button type="submit" className="nlp-submit-btn" disabled={isLoading || !inputText.trim()}>
                  {isLoading ? <div className="loader-spinner" /> : <Send size={18} />}
                </button>
              </form>

              {errorMessage && (
                <div style={{ 
                  color: "#f87171", 
                  backgroundColor: "rgba(239, 68, 68, 0.1)", 
                  padding: "0.75rem 1rem", 
                  borderRadius: "10px", 
                  fontSize: "0.85rem", 
                  border: "1px solid rgba(239, 68, 68, 0.2)"
                }}>
                  {errorMessage}
                </div>
              )}

              <div className="nlp-hints">
                <span style={{ fontSize: "0.8rem", color: "#64748b", alignSelf: "center" }}>Tente:</span>
                {hints.map((hint, idx) => (
                  <span 
                    key={idx} 
                    className="hint-chip"
                    onClick={() => !isLoading && setInputText(hint)}
                  >
                    "{hint}"
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Histórico / Lista de Despesas */}
          <div className="glass-panel">
            <div className="list-header">
              <h2 className="list-title">
                <Clock size={20} style={{ color: "#6366f1" }} />
                Transações Recentes
              </h2>
              <span style={{ fontSize: "0.85rem", color: "#94a3b8" }}>
                {expenses.length} registradas
              </span>
            </div>

            {expenses.length === 0 ? (
              <div className="empty-state">
                <TrendingDown size={48} className="empty-state-icon" />
                <p style={{ margin: 0, fontWeight: 500 }}>Nenhuma transação encontrada</p>
                <p style={{ margin: 0, fontSize: "0.85rem" }}>Use a barra de NLP acima para registrar seu primeiro gasto e veja a mágica em tempo real.</p>
              </div>
            ) : (
              <div className="expenses-container">
                {expenses.map((expense) => (
                  <div key={expense.id} className="expense-item">
                    <div className="expense-left">
                      <div className={`category-icon-wrapper cat-${expense.categoria}`}>
                        {getCategoryIcon(expense.categoria)}
                      </div>
                      <div className="expense-details">
                        <span className="expense-desc">{expense.descricao}</span>
                        <div className="expense-meta">
                          <span style={{ color: CATEGORY_COLORS[expense.categoria], fontWeight: 500 }}>{expense.categoria}</span>
                          <span className="dot-separator"></span>
                          <span>{formatDate(expense.data)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="expense-right">
                      <span className="expense-value">{formatCurrency(expense.valor)}</span>
                      {expense.texto_original && (
                        <span className="original-phrase" title={expense.texto_original}>
                          "{expense.texto_original}"
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Lado Direito: Gráfico de Pizza & Resumo */}
        <section style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          
          {/* Card de Resumo de Gastos */}
          <div className="total-summary-card">
            <div>
              <p className="total-title">Total Gasto</p>
              <h3 className="total-amount">{formatCurrency(totalSpent)}</h3>
            </div>
            <div style={{ textAlign: "right" }}>
              <span className="total-transactions">{expenses.length} transações</span>
            </div>
          </div>

          {/* Gráfico de Pizza por Categoria */}
          <div className="glass-panel chart-card" style={{ flexGrow: 1, display: "flex", flexDirection: "column" }}>
            <h2 style={{ fontSize: "1.25rem", margin: "0 0 1.5rem 0", fontWeight: 600 }}>Distribuição por Categoria</h2>
            
            {chartData.length === 0 ? (
              <div className="empty-state" style={{ flexGrow: 1, justifyContent: "center" }}>
                <TrendingDown size={36} className="empty-state-icon" />
                <p style={{ margin: 0, fontSize: "0.85rem" }}>Aguardando lançamentos para gerar os gráficos estatísticos...</p>
              </div>
            ) : (
              <div style={{ width: "100%", height: 300, flexGrow: 1 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData}
                      cx="50%"
                      cy="45%"
                      innerRadius={65}
                      outerRadius={90}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {chartData.map((entry, index) => (
                        <Cell 
                          key={`cell-${index}`} 
                          fill={CATEGORY_COLORS[entry.name] || "#94a3b8"} 
                        />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                    <Legend 
                      verticalAlign="bottom" 
                      height={40} 
                      iconType="circle"
                      iconSize={8}
                      formatter={(value, entry) => {
                        const amount = expenses
                          .filter(exp => exp.categoria === value)
                          .reduce((acc, curr) => acc + curr.valor, 0);
                        return (
                          <span style={{ fontSize: "0.8rem", color: "#cbd5e1" }}>
                            {value}: <strong style={{ color: "#fff" }}>{formatCurrency(amount)}</strong>
                          </span>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>
      </main>
    </>
  );
}

export default App;
