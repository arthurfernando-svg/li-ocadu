let userId   = localStorage.getItem("userId");
let userName = localStorage.getItem("userName");
let taxas    = {};

const popup      = document.getElementById("popup");
const headerUser = document.getElementById("header-user");
const userLabel  = document.getElementById("user-label");
const userBadge  = document.getElementById("user-badge");
const authMsg    = document.getElementById("auth-msg");

/* ── INICIALIZAÇÃO ── */
if (userId) {
  entrarNaApp(userName);
}

/* ── ALTERNÂNCIA DE ABAS ── */
function switchTab(tab) {
  const isLogin = tab === "login";
  document.getElementById("form-login").style.display    = isLogin ? "flex" : "none";
  document.getElementById("form-register").style.display = isLogin ? "none"  : "flex";
  document.getElementById("form-login").style.flexDirection    = "column";
  document.getElementById("form-register").style.flexDirection = "column";
  document.getElementById("tab-login").classList.toggle("active", isLogin);
  document.getElementById("tab-register").classList.toggle("active", !isLogin);
  clearMsg();
}

function setMsg(text, type) {
  authMsg.textContent  = text;
  authMsg.className    = "auth-msg " + (type || "");
}

function clearMsg() {
  authMsg.textContent = "";
  authMsg.className   = "auth-msg";
}

/* ── ENTRAR NA APP (pós-login) ── */
function entrarNaApp(name) {
  popup.style.display = "none";
  headerUser.style.display = "flex";
  userLabel.textContent = name || "Usuário";
  userBadge.textContent = (name || "U").charAt(0).toUpperCase();
  carregarHistorico();
}

/* ── CADASTRO ── */
document.getElementById("btn-register").onclick = async () => {
  const username = document.getElementById("reg-username").value.trim();
  const email    = document.getElementById("reg-email").value.trim();
  const password = document.getElementById("reg-password").value;
  const confirm  = document.getElementById("reg-confirm").value;
  const terms    = document.getElementById("terms-check").checked;

  if (!username || !email || !password) {
    return setMsg("Preencha todos os campos.", "err");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return setMsg("E-mail inválido.", "err");
  }

  if (password.length < 6) {
    return setMsg("A senha deve ter ao menos 6 caracteres.", "err");
  }

  if (password !== confirm) {
    return setMsg("As senhas não coincidem.", "err");
  }

  if (!terms) {
    return setMsg("Aceite os termos de uso.", "err");
  }

  setMsg("Criando conta...", "");

  try {
    const req  = await fetch("/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, email, password })
    });
    const data = await req.json();

    if (data.success) {
      setMsg("Conta criada! Faça login.", "ok");
      setTimeout(() => switchTab("login"), 1500);
    } else {
      setMsg(data.message || "Erro ao criar conta.", "err");
    }
  } catch {
    setMsg("Erro de conexão com o servidor.", "err");
  }
};

/* ── LOGIN ── */
document.getElementById("btn-login").onclick = async () => {
  const username = document.getElementById("login-username").value.trim();
  const password = document.getElementById("login-password").value;

  if (!username || !password) {
    return setMsg("Preencha usuário e senha.", "err");
  }

  setMsg("Entrando...", "");

  try {
    const req  = await fetch("/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    const data = await req.json();

    if (data.success) {
      userId   = data.userId;
      userName = data.username;
      localStorage.setItem("userId",   userId);
      localStorage.setItem("userName", userName);
      entrarNaApp(userName);
    } else {
      setMsg("Usuário ou senha incorretos.", "err");
    }
  } catch {
    setMsg("Erro de conexão com o servidor.", "err");
  }
};

/* ── LOGOUT ── */
document.getElementById("btn-logout").onclick = () => {
  userId   = null;
  userName = null;
  localStorage.removeItem("userId");
  localStorage.removeItem("userName");
  headerUser.style.display = "none";
  document.getElementById("listaConversoes").innerHTML =
    '<li class="empty-history">Nenhuma conversão realizada ainda.</li>';
  switchTab("login");
  popup.style.display = "flex";
};

/* ── TAXAS DE CÂMBIO ── */
async function inicializar() {
  try {
    const req  = await fetch("https://open.er-api.com/v6/latest/USD");
    const data = await req.json();
    taxas = data.rates;

    const de   = document.getElementById("select-de");
    const para = document.getElementById("select-para");
    de.innerHTML   = "";
    para.innerHTML = "";

    Object.keys(taxas).sort().forEach(code => {
      const opt = `<option value="${code}">${code}</option>`;
      de.innerHTML   += opt;
      para.innerHTML += opt;
    });

    de.value   = "USD";
    para.value = "BRL";

    atualizarCards();
  } catch (e) {
    console.error("Erro ao inicializar:", e);
  }
}

function atualizarCards() {
  if (!taxas.BRL) return;

  document.getElementById("usd-val").innerText =
    "R$ " + taxas.BRL.toFixed(2);
  document.getElementById("eur-val").innerText =
    "R$ " + (taxas.BRL / taxas.EUR).toFixed(2);
  document.getElementById("gbp-val").innerText =
    "R$ " + (taxas.BRL / taxas.GBP).toFixed(2);
  document.getElementById("btc-val").innerText =
    "R$ " + (taxas.BRL / taxas.BTC).toLocaleString("pt-BR", { maximumFractionDigits: 0 });

  const agora = new Date().toLocaleTimeString("pt-BR");
  document.getElementById("data-atualizacao").innerText =
    "Última atualização: " + agora;
}

function calcularTaxa(de, para) {
  return taxas[para] / taxas[de];
}

/* ── CONVERSÃO ── */
document.getElementById("btn-calcular").onclick = async () => {
  if (!userId) {
    alert("Faça login primeiro.");
    return;
  }

  const valor = Number(document.getElementById("input-valor").value);
  const de    = document.getElementById("select-de").value;
  const para  = document.getElementById("select-para").value;

  if (!valor || valor <= 0) {
    alert("Informe um valor válido.");
    return;
  }

  const taxa      = calcularTaxa(de, para);
  const resultado = valor * taxa;

  document.getElementById("resultado").value = resultado.toFixed(2) + " " + para;

  try {
    await fetch("/save-conversion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, moeda: de + "-" + para, valor, resultado })
    });
    carregarHistorico();
  } catch {
    console.error("Erro ao salvar conversão.");
  }
};

/* ── HISTÓRICO ── */
async function carregarHistorico() {
  if (!userId) return;

  try {
    const req  = await fetch("/history/" + userId);
    const data = await req.json();
    const lista = document.getElementById("listaConversoes");

    if (!data.length) {
      lista.innerHTML = '<li class="empty-history">Nenhuma conversão realizada ainda.</li>';
      return;
    }

    lista.innerHTML = data.map(item => {
      const [moedaDe, moedaPara] = item.moeda.split("-");
      const data_str = new Date(item.data).toLocaleString("pt-BR");
      return `<li>
        <strong>${item.valor} ${moedaDe} → ${Number(item.resultado).toFixed(2)} ${moedaPara}</strong>
        <span style="float:right;color:#94a3b8;font-size:12px">${data_str}</span>
      </li>`;
    }).join("");
  } catch {
    console.error("Erro ao carregar histórico.");
  }
}

inicializar();
setInterval(inicializar, 3600000);
