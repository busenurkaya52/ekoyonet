/* ============================================================
   EkoYönet – game.js
   Döviz API + Türkiye Piyasa Verileri + Ekonomi Simülasyonu
   ============================================================ */

// ===================== AUTH SYSTEM =====================
const AUTH_KEY = 'ekoyonet_users';
const SESSION_KEY = 'ekoyonet_session';

function getUsers() {
  return JSON.parse(localStorage.getItem(AUTH_KEY) || '{}');
}
function saveUsers(users) {
  localStorage.setItem(AUTH_KEY, JSON.stringify(users));
}
function getSession() {
  return localStorage.getItem(SESSION_KEY);
}
function setSession(username) {
  localStorage.setItem(SESSION_KEY, username);
}
function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

function showAuthTab(tab) {
  document.getElementById('formLogin').classList.toggle('hidden', tab !== 'login');
  document.getElementById('formRegister').classList.toggle('hidden', tab !== 'register');
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabRegister').classList.toggle('active', tab === 'register');
  document.getElementById('loginError').textContent = '';
  document.getElementById('registerError').textContent = '';
}

function handleLogin() {
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errEl = document.getElementById('loginError');

  if (!username || !password) { errEl.textContent = '⚠️ Kullanıcı adı ve şifre gereklidir.'; return; }

  const users = getUsers();
  if (!users[username]) { errEl.textContent = '❌ Kullanıcı bulunamadı. Kayıt olun.'; return; }
  if (users[username].password !== btoa(password)) { errEl.textContent = '❌ Şifre yanlış.'; return; }

  setSession(username);
  loginSuccess(username);
}

function handleRegister() {
  const username = document.getElementById('regUsername').value.trim();
  const email    = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const password2 = document.getElementById('regPassword2').value;
  const errEl = document.getElementById('registerError');

  if (!username) { errEl.textContent = '⚠️ Kullanıcı adı boş olamaz.'; return; }
  if (username.length < 3) { errEl.textContent = '⚠️ Kullanıcı adı en az 3 karakter olmalı.'; return; }
  if (password.length < 6) { errEl.textContent = '⚠️ Şifre en az 6 karakter olmalı.'; return; }
  if (password !== password2) { errEl.textContent = '❌ Şifreler eşleşmiyor.'; return; }

  const users = getUsers();
  if (users[username]) { errEl.textContent = '❌ Bu kullanıcı adı zaten alınmış.'; return; }

  users[username] = { password: btoa(password), email, createdAt: new Date().toISOString() };
  saveUsers(users);
  setSession(username);
  loginSuccess(username);
}

function guestLogin() {
  loginSuccess('Misafir');
}

function loginSuccess(username) {
  document.getElementById('authOverlay').classList.add('hidden');
  // Update navbar
  const initial = username.charAt(0).toUpperCase();
  document.getElementById('navAvatar').textContent = initial;
  document.getElementById('navUsername').textContent = username;
  // Greet user in news
  if (typeof G !== 'undefined' && G.turn) {
    addNews(`👋 Hoş geldiniz, <b>${username}</b>! Türkiye ekonomisini yönetmeye başlıyorsunuz.`, 'good');
  }
}

function handleLogout() {
  clearSession();
  document.getElementById('authOverlay').classList.remove('hidden');
  document.getElementById('navAvatar').textContent = '👤';
  document.getElementById('navUsername').textContent = 'Misafir';
  document.getElementById('loginUsername').value = '';
  document.getElementById('loginPassword').value = '';
  document.getElementById('loginError').textContent = '';
}

function checkAutoLogin() {
  const session = getSession();
  if (session) {
    loginSuccess(session);
  }
}

// ===================== CLOCK =====================
function updateClock() {
  const now = new Date();
  document.getElementById('liveClock').textContent =
    now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
setInterval(updateClock, 1000);
updateClock();

// ===================== TAB SYSTEM =====================
function switchTab(tab) {
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + tab).classList.add('active');
  document.querySelector(`[data-tab="${tab}"]`).classList.add('active');
  if (tab === 'charts') renderCharts();
}

// ===================== MARKET DATA =====================
const CURRENCY_META = {
  USD: { flag: '🇺🇸', name: 'ABD Doları' },
  EUR: { flag: '🇪🇺', name: 'Euro' },
  GBP: { flag: '🇬🇧', name: 'İngiliz Sterlini' },
  JPY: { flag: '🇯🇵', name: 'Japon Yeni' },
  CHF: { flag: '🇨🇭', name: 'İsviçre Frangı' },
  SAR: { flag: '🇸🇦', name: 'Suudi Riyali' },
  AED: { flag: '🇦🇪', name: 'BAE Dirhemi' },
  CNY: { flag: '🇨🇳', name: 'Çin Yuanı' },
  RUB: { flag: '🇷🇺', name: 'Rus Rublesi' },
  CAD: { flag: '🇨🇦', name: 'Kanada Doları' },
  AUD: { flag: '🇦🇺', name: 'Avustralya Doları' },
  SEK: { flag: '🇸🇪', name: 'İsveç Kronası' },
};

const DISPLAY_CURRENCIES = ['USD','EUR','GBP','JPY','CHF','SAR','AED','CNY','RUB','CAD','AUD','SEK'];

let lastRates = {};

async function fetchMarketData() {
  document.getElementById('updateStatus').textContent = '⏳ Döviz verileri alınıyor...';
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/TRY');
    const data = await res.json();
    if (data.result !== 'success') throw new Error('API hatası');

    const tryRates = data.rates; // TRY bazlı
    // TRY/XXX → XXX/TRY: 1/tryRates[XXX]
    const grid = document.getElementById('currencyGrid');
    grid.innerHTML = '';

    DISPLAY_CURRENCIES.forEach(code => {
      const meta = CURRENCY_META[code];
      const rate = tryRates[code] ? (1 / tryRates[code]) : null;
      const prev = lastRates[code];
      let changeClass = '';
      let changeText = '';

      if (rate && prev) {
        const pct = ((rate - prev) / prev) * 100;
        changeClass = pct >= 0 ? 'positive-glow' : 'negative-glow';
        changeText = `${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct).toFixed(2)}%`;
      }

      if (rate) lastRates[code] = rate;

      const val = rate ? rate.toFixed(code === 'JPY' ? 2 : 4) : '--';

      grid.innerHTML += `
        <div class="currency-card ${changeClass}">
          <div class="cc-top">
            <span class="cc-flag">${meta.flag}</span>
            <span class="cc-code">${code}/TRY</span>
          </div>
          <div class="cc-rate">₺${val}</div>
          <div class="cc-name">${meta.name} ${changeText ? `<span style="color:${pct >= 0 ? 'var(--green)':'var(--red)'};">${changeText}</span>` : ''}</div>
        </div>`;
    });

    // Hero
    const usd = tryRates['USD'] ? (1 / tryRates['USD']).toFixed(4) : '--';
    const eur = tryRates['EUR'] ? (1 / tryRates['EUR']).toFixed(4) : '--';
    const gbp = tryRates['GBP'] ? (1 / tryRates['GBP']).toFixed(4) : '--';
    document.getElementById('heroUSD').textContent = '₺' + usd;
    document.getElementById('heroEUR').textContent = '₺' + eur;
    document.getElementById('heroGBP').textContent = '₺' + gbp;

    document.getElementById('updateStatus').textContent =
      `✅ Son güncelleme: ${new Date().toLocaleTimeString('tr-TR')} | Kaynak: open.er-api.com`;

    // BTC simulation (free API doesn't have crypto, use rough estimate)
    fetchBTC();
  } catch (e) {
    document.getElementById('updateStatus').textContent = '❌ Veri alınamadı. Yenile butonuna basın.';
    useFallbackRates();
  }
}

async function fetchBTC() {
  try {
    const r = await fetch('https://api.coindesk.com/v1/bpi/currentprice/USD.json');
    const d = await r.json();
    const price = d.bpi.USD.rate_float;
    document.getElementById('btcUSD').textContent = '$' + price.toLocaleString('en-US', { maximumFractionDigits: 0 });
    document.getElementById('btcChange').textContent = '▲ market';
    document.getElementById('btcChange').className = 'mi-change positive';
  } catch {
    document.getElementById('btcUSD').textContent = '~$83,200';
    document.getElementById('btcChange').className = 'mi-change positive';
    document.getElementById('btcChange').textContent = '(tahmini)';
  }
}

function useFallbackRates() {
  const fallback = {
    USD: 45.62, EUR: 53.00, GBP: 61.48, JPY: 0.287,
    CHF: 51.23, SAR: 12.16, AED: 12.42, CNY: 6.38,
    RUB: 0.485, CAD: 33.27, AUD: 29.39, SEK: 4.25
  };
  const grid = document.getElementById('currencyGrid');
  grid.innerHTML = '';
  DISPLAY_CURRENCIES.forEach(code => {
    const meta = CURRENCY_META[code];
    grid.innerHTML += `
      <div class="currency-card">
        <div class="cc-top"><span class="cc-flag">${meta.flag}</span><span class="cc-code">${code}/TRY</span></div>
        <div class="cc-rate">₺${fallback[code].toFixed(code==='JPY'?3:4)}</div>
        <div class="cc-name">${meta.name} <span style="color:var(--text2);font-size:0.7rem;">(yedek)</span></div>
      </div>`;
  });
  document.getElementById('heroUSD').textContent = '₺' + fallback.USD;
  document.getElementById('heroEUR').textContent = '₺' + fallback.EUR;
  document.getElementById('heroGBP').textContent = '₺' + fallback.GBP;
}

// ===================== SCENARIOS & DYNAMIC OBJECTIVES =====================
const SCENARIOS = [
  {
    name: 'Enflasyonla Savaş',
    icon: '🔥',
    desc: 'Ülke yüksek enflasyon sarmalında! Halkın alım gücü eriyor, önceliğin fiyat istikrarı.',
    start: { inflation: [55, 75], unemployment: [8, 10], growth: [1.5, 3], budget: [-600, -300], happiness: [30, 45], reserves: [80, 110], rate: [35, 42] },
    objectives: [
      { id: 'obj1', text: 'Enflasyonu %15 altına indir', check: (g) => g.inflation < 15 },
      { id: 'obj2', text: 'Mutluluğu %55 üzerine çıkar', check: (g) => g.happiness > 55 },
      { id: 'obj3', text: 'Büyümeyi pozitif tut', check: (g) => g.growth > 0 },
      { id: 'obj4', text: 'Döviz kurunu stabilize et', check: (g) => g.exchangeRate < 50 }
    ]
  },
  {
    name: 'İstihdam Hamlesi',
    icon: '👷',
    desc: 'Ekonomi durgun ve işsizlik rekor seviyede. Genç nüfus iş bekliyor.',
    start: { inflation: [15, 25], unemployment: [15, 22], growth: [-1, 1], budget: [-400, -200], happiness: [35, 50], reserves: [100, 130], rate: [30, 35] },
    objectives: [
      { id: 'obj1', text: 'İşsizliği %8 altına indir', check: (g) => g.unemployment < 8 },
      { id: 'obj2', text: 'Yıllık büyümeyi %5 üzerine çıkar', check: (g) => g.growth > 5 },
      { id: 'obj3', text: 'Gençlerin desteğini %60 yap', check: (g) => g.groups.youth > 60 },
      { id: 'obj4', text: 'Halk desteğini %60 üzerine çıkar', check: (g) => g.approval > 60 }
    ]
  },
  {
    name: 'Borç Kıskacı',
    icon: '⛓️',
    desc: 'Bütçe açıkları ve kamu borcu yönetilemez halde. Keskin önlemler alınmalı.',
    start: { inflation: [30, 45], unemployment: [9, 12], growth: [2, 4], budget: [-1500, -1000], happiness: [40, 55], reserves: [30, 60], rate: [40, 50] },
    objectives: [
      { id: 'obj1', text: 'Bütçeyi dengeye ulaştır (0+ B₺)', check: (g) => g.budget >= 0 },
      { id: 'obj2', text: 'Enflasyonu %20 altına çek', check: (g) => g.inflation < 20 },
      { id: 'obj3', text: 'Döviz rezervini $150M yap', check: (g) => g.reserves > 150 },
      { id: 'obj4', text: 'Yabancı yatırımı artır', check: (g) => g.investment > 20 }
    ]
  },
  {
    name: 'Altın Çağ Koruma',
    icon: '🌟',
    desc: 'Ekonomi şu an çok iyi durumda. Bu istikrarı korumak ve geliştirmek senin elinde.',
    start: { inflation: [8, 12], unemployment: [4, 6], growth: [4, 6], budget: [50, 200], happiness: [70, 85], reserves: [200, 250], rate: [28, 32] },
    objectives: [
      { id: 'obj1', text: 'Tek haneli enflasyonu koru', check: (g) => g.inflation < 10 },
      { id: 'obj2', text: 'Mutluluğu %90 üzerine taşı', check: (g) => g.happiness > 90 },
      { id: 'obj3', text: 'Sürdürülebilir %4+ büyüme sağla', check: (g) => g.growth > 4 },
      { id: 'obj4', text: 'Tüm grupları mutlu et', check: (g) => Object.values(g.groups).every(v => v > 65) }
    ]
  }
];

// ===================== GAME STATE =====================
let G = {};

function initGame() {
  let sc, startVals;

  // Use session data if in multiplayer, otherwise randomize
  if (MP.active && MP.sessionData) {
    sc = MP.sessionData.scenario;
    startVals = MP.sessionData.startVals;
  } else {
    sc = SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)];
    const rand = (arr) => arr[0] + Math.random() * (arr[1] - arr[0]);
    startVals = {
      inflation: rand(sc.start.inflation),
      unemployment: rand(sc.start.unemployment),
      growth: rand(sc.start.growth),
      budget: rand(sc.start.budget),
      happiness: rand(sc.start.happiness)
    };
  }

  G = {
    turn: 1,
    maxTurns: 20,
    year: 2025,
    scenario: sc,
    runOver: false, // Local run state
    // ...
    tax: 25,
    interest: 50,
    spending: 30,
    money: 20,
    minWage: 17002,
    education: 15,
    energy: 15,
    defense: 10,
    health: 15,
    socialSupport: 10,
    // Indicators
    inflation: startVals.inflation,
    unemployment: startVals.unemployment,
    growth: startVals.growth,
    budget: startVals.budget,
    happiness: startVals.happiness,
    approval: 50,
    exchangeRate: startVals.exchangeRate || 32.5,
    reserves: startVals.reserves || 120,
    investment: 15,
    gdp: 1100,
    debt: 32,
    groups: { youth: 50, retirees: 50, workers: 50, employers: 50, middle: 50 },
    electionTurn: 0,
    isElectionYear: false,
    score: 0,
    history: { 
      inflation: [], unemployment: [], growth: [], budget: [], happiness: [], 
      interest: [], exchangeRate: [], reserves: [], debt: [], investment: [],
      youth: [], retirees: [], workers: [], employers: [], middle: [],
      health: [], socialSupport: [], risk: []
    }
  };
  
  usedEvents.clear();
  usedDecisions.clear();
  G.hintsLeft = 5;
  G.eventModifiers = {};
  G.activeEvent = null;
  
  document.getElementById('hintsLeft').textContent = G.hintsLeft;
  document.getElementById('btnHint').disabled = false;
  
  pushHistory();

  // Reset UI
  syncSlidersFromState();
  renderKPIs();
  renderCountryPanel();
  renderGroupSupport(); // New
  updatePolicyPreview();
  document.getElementById('newsFeed').innerHTML = '';
  
  // Show scenario intro
  addNews(`🏗️ <b>Senaryo: ${sc.name}</b>`, 'info');
  addNews(sc.desc, 'normal');
  
  document.getElementById('gameOverlay').classList.add('hidden');
  document.getElementById('resultBox').classList.add('hidden');
  document.getElementById('eventBanner').classList.add('hidden');
  resetObjectivesUI();
}

function syncSlidersFromState() {
  document.getElementById('sliderTax').value = G.tax;
  document.getElementById('sliderInterest').value = G.interest;
  document.getElementById('sliderSpend').value = G.spending;
  document.getElementById('sliderMoney').value = G.money;
  document.getElementById('sliderWage').value = G.minWage;
  document.getElementById('sliderEducation').value = G.education;
  document.getElementById('sliderEnergy').value = G.energy;
  document.getElementById('sliderDefense').value = G.defense;
  document.getElementById('sliderHealth').value = G.health;
  document.getElementById('sliderSocial').value = G.socialSupport;

  document.getElementById('displayTax').textContent = '%' + G.tax;
  document.getElementById('displayInterest').textContent = '%' + G.interest;
  document.getElementById('displaySpend').textContent = '%' + G.spending;
  document.getElementById('displayMoney').textContent = '%' + G.money;
  document.getElementById('displayWage').textContent = G.minWage.toLocaleString('tr-TR') + '₺';
  document.getElementById('displayEducation').textContent = '%' + G.education;
  document.getElementById('displayEnergy').textContent = '%' + G.energy;
  document.getElementById('displayDefense').textContent = '%' + G.defense;
  document.getElementById('displayHealth').textContent = '%' + G.health;
  document.getElementById('displaySocial').textContent = '%' + G.socialSupport;
}

// ===================== SLIDER CALLBACKS =====================
function updateSlider(which) {
  const val = parseInt(document.getElementById('slider' + which).value);
  const display = document.getElementById('display' + which);
  
  if (which === 'Tax') G.tax = val;
  else if (which === 'Interest') G.interest = val;
  else if (which === 'Spend') G.spending = val;
  else if (which === 'Money') G.money = val;
  else if (which === 'Wage') G.minWage = val;
  else if (which === 'Education') G.education = val;
  else if (which === 'Energy') G.energy = val;
  else if (which === 'Defense') G.defense = val;
  else if (which === 'Health') G.health = val;
  else if (which === 'Social') G.socialSupport = val;

  if (display) {
    if (which === 'Wage') display.textContent = val.toLocaleString('tr-TR') + '₺';
    else display.textContent = '%' + val;
  }

  updateSliderEffect(which, val);
  updatePolicyPreview();
}

function updateSliderEffect(which, val) {
  const el = document.getElementById('effect' + which);
  if (!el) return;
  if (which === 'Tax') {
    if (val < 15) el.textContent = '⚠️ Çok düşük vergi: bütçe açığı artar';
    else if (val < 30) el.textContent = '✅ Dengeli vergi: büyüme desteklenir';
    else if (val < 45) el.textContent = '⚠️ Yüksek vergi: yatırım yavaşlar';
    else el.textContent = '🔴 Çok yüksek: ekonomik kaçış riski';
  } else if (which === 'Interest') {
    if (val < 15) el.textContent = '⚠️ Çok gevşek: enflasyon tehlikeli yükselir';
    else if (val < 30) el.textContent = '📉 Destekleyici para politikası';
    else if (val < 50) el.textContent = '⚖️ Enflasyonu dizginler, büyüme feda edilir';
    else el.textContent = '🔴 Aşırı sıkı: büyüme durur, işsizlik artar';
  } else if (which === 'Spend') {
    if (val < 15) el.textContent = '✂️ Kemer sıkma: işsizlik artar';
    else if (val < 35) el.textContent = '✅ Makul harcama dengesi';
    else if (val < 55) el.textContent = '⚠️ Yüksek harcama: bütçe baskısı';
    else el.textContent = '🔴 Aşırı harcama: borç krizi riski';
  } else if (which === 'Money') {
    if (val < 10) el.textContent = '💎 Sıfıra yakın para arzı: döviz güçlenir';
    else if (val < 25) el.textContent = '✅ Kontrollü büyüme desteği';
    else if (val < 50) el.textContent = '⚠️ Enflasyonu körükler';
    else el.textContent = '🔴 Hiperenflasyon riski!';
  }
}

function updatePolicyPreview() {
  const lines = [];
  if (G.tax < 20) lines.push('📉 Düşük vergiyle büyüme teşvik ediliyor');
  else if (G.tax > 40) lines.push('📋 Yüksek vergi refahı destekliyor');
  if (G.interest > 45) lines.push('🏦 Sıkı para politikasıyla enflasyon baskılanıyor');
  else if (G.interest < 20) lines.push('💸 Düşük faiz kredi genişlemesini hızlandırıyor');
  if (G.spending > 50) lines.push('🏗️ Büyük kamu yatırımları istihdam yaratıyor');
  if (G.money > 40) lines.push('⚠️ Para arzı artışı enflasyon riski barındırıyor');
  if (G.minWage > 25000) lines.push('💸 Yüksek asgari ücret tüketimi artırır ama maliyet enflasyonu yaratır');
  if (G.education > 30) lines.push('🎓 Eğitime yatırım uzun vadeli verimliliği artırır');
  if (G.health > 25) lines.push('🏥 Sağlık harcamaları toplumsal dayanıklılığı artırıyor');
  if (G.socialSupport > 20) lines.push('🤝 Güçlü sosyal yardımlar yoksulluğu azaltıyor');
  if (lines.length === 0) lines.push('⚖️ Dengeli politika uygulanıyor');
  document.getElementById('policyPreview').innerHTML = lines.join('<br>');
}

// ===================== ECONOMICS ENGINE =====================
function computeEconomics() {
  const em = G.eventModifiers;
  const p = G.prevPolicy || { tax: 25, interest: 50, spending: 30, money: 20, wage: 17002, rate: 32.5 };

  // --- EXCHANGE RATE (USD/TRY) ---
  let dRate = (G.inflation / 15) + (G.money / 30) - (G.interest / 45);
  if (G.reserves < 100) dRate += 0.5;
  G.exchangeRate = clamp(G.exchangeRate + dRate * 0.2, 10, 60);

  // --- INFLATION ---
  let dInflation = (G.money - 20) * 0.2 + (dRate * 0.5);
  const wageChangePct = ((G.minWage - p.wage) / p.wage) * 100;
  if (wageChangePct > 5) dInflation += wageChangePct * 0.15;
  dInflation -= (G.interest - 40) * 0.2;
  dInflation += (em.inflationBoost || 0);
  G.inflation = clamp(G.inflation + dInflation, 1, 150);

  // --- GROWTH ---
  let dGrowth = (G.energy / 10 * 0.5) + (G.education / 10 * 0.3) + (G.investment / 10 * 0.4);
  dGrowth -= (G.tax - 25) * 0.1;
  dGrowth -= (G.interest - 40) * 0.1;
  dGrowth -= (G.inflation > 30 ? (G.inflation - 30) * 0.05 : 0);
  G.growth = clamp(G.growth + dGrowth * 0.2, -10, 15);

  // --- UNEMPLOYMENT ---
  let dUne = (G.growth > 3 ? -0.5 : 0.2) + (G.minWage > p.wage ? 0.3 : -0.1);
  dUne -= (G.spending / 40);
  G.unemployment = clamp(G.unemployment + dUne, 2, 30);

  // --- INVESTMENT ---
  let dInv = (G.growth * 0.5) + (G.interest < 40 ? 1 : -0.5) - (G.inflation / 20);
  if (G.exchangeRate > p.rate || G.exchangeRate > 45) dInv -= 2;
  G.investment = clamp(G.investment + dInv, 0, 100);

  // --- RESERVES ---
  let dRes = (G.interest / 10 * 2) - (dRate > 0 ? 5 : -2);
  G.reserves = clamp(G.reserves + dRes, 10, 500);

  // --- BUDGET ---
  const revenue = (G.tax / 25) * 400 + (G.growth * 10);
  const costs = (G.spending / 30) * 350 + (G.minWage / 500) + (G.energy + G.education + G.defense + G.health + G.socialSupport) * 6;
  G.budget = clamp(G.budget + (revenue - costs), -5000, 1000);
  G.debt = clamp(G.debt + (G.budget < 0 ? 0.5 : -0.2), 10, 150);

  // --- RISK INDEX ---
  // Formula: Higher inflation, unemployment, debt = higher risk. Higher growth, reserves = lower risk.
  let risk = (G.inflation * 0.3) + (G.unemployment * 0.3) + (G.debt * 0.2) - (G.growth * 0.1) - (G.reserves / 20);
  G.riskIndex = clamp(risk + 20, 0, 100);

  // --- GROUPS SUPPORT ---
  const g = G.groups;
  g.workers = clamp(g.workers + (wageChangePct > 0 ? 5 : -2) - (G.inflation / 10) + (G.socialSupport / 4), 0, 100);
  g.youth = clamp(g.youth + (G.education / 5) + (G.growth > 0 ? 2 : -2) - (G.unemployment / 2), 0, 100);
  g.retirees = clamp(g.retirees - (G.inflation / 5) + (G.spending / 10) + (G.health / 3), 0, 100);
  g.employers = clamp(g.employers - (G.tax / 5) - (wageChangePct > 5 ? 5 : 0) + (G.growth > 2 ? 3 : 0), 0, 100);
  g.middle = clamp(g.middle + (G.growth > 2 ? 2 : -2) - (G.inflation / 8) - (G.exchangeRate > 40 ? 5 : 0) + (G.health / 5), 0, 100);

  G.approval = (g.youth + g.retirees + g.workers + g.employers + g.middle) / 5;
  G.happiness = G.approval;

  G.lastReport = {
    inflation: [], unemployment: [], growth: [], happiness: [], budget: [], risk: []
  };
  // Populate causal reasons for report (simplified)
  if (dInflation > 0) G.lastReport.inflation.push('Para arzı ve kur etkisi.'); else G.lastReport.inflation.push('Sıkı politika etkili.');
  if (dGrowth > 0) G.lastReport.growth.push('Yatırımlar büyümeyi körüklüyor.'); else G.lastReport.growth.push('Yüksek faiz baskısı.');
  if (dUne < 0) G.lastReport.unemployment.push('Ekonomik canlanma istihdam yarattî.'); else G.lastReport.unemployment.push('Durgunluk işsizliği artırdı.');
  if (G.budget < 0) G.lastReport.budget.push('Harcamalar gelirleri aşıyor.'); else G.lastReport.budget.push('Mali disiplin sağlanıyor.');
  if (risk > 60) G.lastReport.risk.push('Yüksek borç ve enflasyon riski var.'); else G.lastReport.risk.push('Ekonomik göstergeler güven veriyor.');

  G.electionTurn++;
  if (G.electionTurn % 5 === 0) {
    G.isElectionYear = true;
  }

  // Clear event modifiers
  G.eventModifiers = {};
  G.prevPolicy = { tax: G.tax, interest: G.interest, spending: G.spending, money: G.money, wage: G.minWage, rate: G.exchangeRate };
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

// ===================== RANDOM EVENTS =====================
const EVENTS = [
  {
    id: 'oil', icon: '🛢️', title: 'Petrol Krizi!',
    desc: 'Küresel petrol arzı kesintiye uğradı. Enerji fiyatları fırladı, üretim maliyetleri arttı.',
    mods: { inflationBoost: 5, growthBoost: -1.5, happinessBoost: -8 },
    newsText: 'OLAY – Petrol krizi ekonomiyi sarstı! Enflasyon yükseldi, büyüme geriledi.',
    type: 'bad'
  },
  {
    id: 'bank', icon: '🏦', title: 'Bankacılık Krizi!',
    desc: 'Büyük bir banka batma eşiğine geldi. Kredi piyasaları dondu, güven sarsıldı.',
    mods: { growthBoost: -3, happinessBoost: -12, unemploymentBoost: 2 },
    newsText: 'OLAY – Bankacılık krizi yaşandı! Büyüme sert düştü, işsizlik tırmandı.',
    type: 'bad'
  },
  {
    id: 'recession', icon: '📉', title: 'Küresel Resesyon!',
    desc: 'Dünya ekonomisi resesyona girdi. İhracat daraldı, dış talep çöktü.',
    mods: { growthBoost: -4, unemploymentBoost: 3, happinessBoost: -10 },
    newsText: 'OLAY – Küresel resesyon! Türkiye ihracatı eridi, işsizlik tırmandı.',
    type: 'bad'
  },
  {
    id: 'earthquake', icon: '🌋', title: 'Doğal Afet!',
    desc: 'Büyük bir deprem önemli şehirleri vurdu. Yeniden yapılanma harcamaları zorunlu.',
    mods: { growthBoost: -2, happinessBoost: -15, inflationBoost: 3 },
    newsText: 'OLAY – Deprem felaket yarattı! Ekonomik aktivite geriledi.',
    type: 'bad'
  },
  {
    id: 'tourism', icon: '✈️', title: 'Turizm Patlaması!',
    desc: 'Turizm rekor kırdı! Döviz girişi arttı, istihdam yükseldi.',
    mods: { growthBoost: 2, happinessBoost: 8, unemploymentBoost: -1 },
    newsText: 'HABER – Turizm patlaması! Büyüme ve istihdam iyileşti.',
    type: 'good'
  },
  {
    id: 'invest', icon: '💼', title: 'Yabancı Yatırım Akışı!',
    desc: 'Büyük yabancı yatırım paketi açıklandı. Üretim kapasitesi artıyor.',
    mods: { growthBoost: 2.5, unemploymentBoost: -1.5, happinessBoost: 6 },
    newsText: 'HABER – Yabancı yatırım geldi! Büyüme ivme kazandı.',
    type: 'good'
  },
  {
    id: 'harvest', icon: '🌾', title: 'Bol Hasat!',
    desc: 'Tarımsal üretim rekor düzeyde. Gıda enflasyonu geriledi.',
    mods: { inflationBoost: -4, happinessBoost: 6 },
    newsText: 'HABER – Bol hasat gıda enflasyonunu düşürdü, halk memnuniyeti arttı.',
    type: 'good'
  },
];

const DECISION_EVENTS = [
  {
    id: 'imf', title: 'IMF Paket Teklifi', icon: '🏦',
    desc: 'Ekonomik dar boğazdan çıkış için IMF 50B$ kredi ve kemer sıkma paketi öneriyor. Kabul edelim mi?',
    options: [
      { text: 'Kabul Et (+Res, -Hap)', action: () => { G.reserves += 50; G.happiness -= 15; G.debt += 5; addNews('Hükümet IMF paketini imzaladı, kemer sıkma başladı.', 'bad'); } },
      { text: 'Reddet (+Ind, -Inv)', action: () => { G.inflation += 5; G.investment -= 10; addNews('IMF teklifi reddedildi, yerli sermaye odaklı yola devam.', 'good'); } }
    ]
  },
  {
    id: 'togg', title: 'Yerli Teknoloji Yatırımı', icon: '⚙️',
    desc: 'Büyük bir teknoloji kampüsü kurmak için hazineden devasa pay ayırabiliriz.',
    options: [
      { text: 'Yatırım Yap (+Gro, -Bud)', action: () => { G.growth += 3; G.budget -= 200; G.groups.youth += 10; addNews('Dev teknoloji hamlesi başlatıldı!', 'good'); } },
      { text: 'Ertele (+Bud, -Gro)', action: () => { G.budget += 50; G.growth -= 1; addNews('Teknoloji yatırımları bütçe disiplini için ertelendi.', 'warn'); } }
    ]
  },
  {
    id: 'tax_cut', title: 'Vergi Affı Talebi', icon: '📝',
    desc: 'İş dünyası biriken borçlar için vergi affı ve yapılandırma bekliyor.',
    options: [
      { text: 'Af Çıkar (+Emp, -Bud)', action: () => { G.groups.employers += 15; G.budget -= 150; addNews('Vergi affı iş dünyasında sevinçle karşılandı.', 'good'); } },
      { text: 'Sıkı Dur (+Bud, -Emp)', action: () => { G.budget += 100; G.groups.employers -= 10; addNews('Vergi disiplininden taviz verilmedi.', 'warn'); } }
    ]
  }
];

let usedEvents = new Set();
let usedDecisions = new Set();

function maybeFireEvent() {
  // Multiplication Mode: Use pre-determined schedule
  if (MP.active && MP.sessionData) {
    const ev = MP.sessionData.eventSchedule[G.turn];
    if (ev) {
      showEvent(ev);
      G.eventModifiers = { ...ev.mods };
      addNews(ev.newsText, ev.type === 'bad' ? 'bad' : 'good');
    }
    return;
  }

  // Single Player: 35% chance per turn after turn 2
  if (G.turn < 3) return;
  if (Math.random() > 0.35) return;
  const available = EVENTS.filter(e => !usedEvents.has(e.id));
  if (available.length === 0) { usedEvents.clear(); return; }
  const ev = available[Math.floor(Math.random() * available.length)];
  usedEvents.add(ev.id);
  showEvent(ev);
  G.eventModifiers = { ...ev.mods };
  addNews(ev.newsText, ev.type === 'bad' ? 'bad' : 'good');
}

function showEvent(ev) {
  document.getElementById('eventIcon').textContent = ev.icon;
  document.getElementById('eventTitle').textContent = ev.title;
  document.getElementById('eventDesc').textContent = ev.desc;
  document.getElementById('eventBanner').classList.remove('hidden');
}

function showChoiceModal(dec) {
  document.getElementById('choiceEmoji').textContent = dec.icon;
  document.getElementById('choiceTitle').textContent = dec.title;
  document.getElementById('choiceDesc').textContent = dec.desc;
  
  const b1 = document.getElementById('btnChoice1');
  const b2 = document.getElementById('btnChoice2');
  
  b1.querySelector('.cb-title').textContent = dec.options[0].text;
  b2.querySelector('.cb-title').textContent = dec.options[1].text;
  
  b1.onclick = () => makeChoice(dec, 0);
  b2.onclick = () => makeChoice(dec, 1);
  
  document.getElementById('choiceModal').classList.remove('hidden');
}

function makeChoice(dec, index) {
  dec.options[index].action();
  document.getElementById('choiceModal').classList.add('hidden');
  renderKPIs();
  renderCountryPanel();
  renderGroupSupport();
}

function showElectionModal() {
  if (G.runOver || G.turn >= G.maxTurns) return;
  const win = G.approval > 50;
  const emoji = win ? '🎉' : '❌';
  const title = win ? 'Seçimi Kazandınız!' : 'Seçimi Kaybettiniz...';
  const desc = win 
    ? `Halkın %${Math.round(G.approval)} desteğiyle yeni bir dönem başlıyor. Ekonomik güven arttı!` 
    : `Halkın desteği %${Math.round(G.approval)}'de kaldı. Koalisyon kurulamadı veya muhalefet kazandı.`;
  
  if (win) {
    G.investment += 10;
    G.reserves += 5;
    addNews('SEÇİM: Mevcut hükümet güven tazeledi!', 'good');
  } else {
    G.gameOver = true;
    endGame(true);
  }

  // Reuse choice modal for election result
  document.getElementById('choiceEmoji').textContent = emoji;
  document.getElementById('choiceTitle').textContent = title;
  document.getElementById('choiceDesc').textContent = desc;
  
  const b1 = document.getElementById('btnChoice1');
  const b2 = document.getElementById('btnChoice2');
  
  b1.querySelector('.cb-title').textContent = win ? 'Devam Et' : 'Oyunu Bitir';
  b2.classList.add('hidden');
  
  b1.onclick = () => {
    document.getElementById('choiceModal').classList.add('hidden');
    b2.classList.remove('hidden');
    if (!win) {
      // Logic for game over already handled
    }
  };
  
  document.getElementById('choiceModal').classList.remove('hidden');
  G.isElectionYear = false;
}

// ===================== NEXT TURN =====================
function nextTurn() {
  // Eğer oyun zaten bittiyse veya limit aşıldıysa sonlandırıcıyı tetikle
  if (G.runOver || G.turn > G.maxTurns) { 
    return; 
  }
  
  // Eğer tam 20. turdaysak ve butona basıldıysa oyuncuyu bitir
  if (G.turn === G.maxTurns) {
    finishCurrentPlayer(false);
    return;
  }

  // Save old values
  const oldState = { ...G };

  G.turn++;
  G.year++;

  // 40% Decision chance per turn after turn 3
  if (G.turn > 3 && Math.random() < 0.4) {
    const avail = DECISION_EVENTS.filter(d => !usedDecisions.has(d.id));
    if (avail.length > 0) {
      const dec = avail[Math.floor(Math.random() * avail.length)];
      usedDecisions.add(dec.id);
      showChoiceModal(dec);
    }
  }

  maybeFireEvent();
  computeEconomics();
  pushHistory();

  // Scoring logic
  // Dengeli Puanlama Mantığı (Her tur birikir)
  const turnScore = Math.round(
    (G.approval * 4) +          // Halk desteği önemli
    (G.growth * 15) -           // Büyüme bonusu
    (G.inflation * 5) -         // Enflasyon cezası
    (G.unemployment * 8) +      // İşsizlik cezası
    (G.reserves / 5) -          // Rezerv katkısı
    (G.debt / 3)                // Borç yükü cezası
  );
  
  G.score += Math.max(10, turnScore); // Her tur en az 10 puan (eğer çok kötü değilse)

  // Election trigger (every 5 turns, but NOT on the final turn)
  if (G.turn % 5 === 0 && G.turn < G.maxTurns) {
    if (!G.MP || !G.MP.isElectionYear) { // Avoid duplicate trigger
       G.isElectionYear = true;
       showElectionModal();
    }
  }

  renderKPIs();
  renderCountryPanel();
  checkObjectives();
  generateTurnNews(oldState);

  renderKPIs();
  renderCountryPanel();
  checkObjectives();
  generateTurnNews(oldState);

  // --- 20. TUR KONTROLÜ (BU NOKTADA OYUNCUNUN TURU BİTER) ---
  if (G.turn >= G.maxTurns) { 
     finishCurrentPlayer(false); // 20 Tur Tamamlandı
     return; // Tur akışını burada kesiyoruz
  }
  
  if (G.happiness < 5 || G.inflation > 130 || G.approval < 5) { 
    finishCurrentPlayer(true); // Elendi
    return; // Tur akışını burada kesiyoruz
  }
  
  if (document.getElementById('tab-charts').classList.contains('active')) renderCharts();
}

// ===================== RENDER KPIs =====================
function renderKPIs() {
  const inf = G.inflation;
  const une = G.unemployment;
  const rate = G.exchangeRate;
  const res = G.reserves;
  const inv = G.investment;

  document.getElementById('gInflasyon').textContent = inf.toFixed(1) + '%';
  document.getElementById('gIssizlik').textContent = une.toFixed(1) + '%';
  document.getElementById('gRate').textContent = rate.toFixed(2);
  document.getElementById('gReserves').textContent = '$' + res.toFixed(1) + 'B';
  document.getElementById('gInvestment').textContent = inv.toFixed(1);

  // Fill bars
  document.getElementById('fillInflation').style.width = clamp(inf, 0, 100) + '%';
  document.getElementById('fillUnemployment').style.width = clamp(une * 3, 0, 100) + '%';
  document.getElementById('fillRate').style.width = clamp((rate / 60) * 100, 0, 100) + '%';
  document.getElementById('fillReserves').style.width = clamp((res / 300) * 100, 0, 100) + '%';
  document.getElementById('fillInvestment').style.width = clamp(inv * 2, 0, 100) + '%';

  // Color the KPI cards
  colorKPI('kpi-inflation', inf < 10 ? 'good' : inf < 30 ? 'warn' : 'bad');
  colorKPI('kpi-unemployment', une < 5 ? 'good' : une < 10 ? 'warn' : 'bad');
  colorKPI('kpi-rate', rate < 35 ? 'good' : rate < 50 ? 'warn' : 'bad');
  colorKPI('kpi-reserves', res > 150 ? 'good' : res > 80 ? 'warn' : 'bad');
  colorKPI('kpi-investment', inv > 40 ? 'good' : inv > 20 ? 'warn' : 'bad');
  colorKPI('kpi-risk', G.riskIndex < 30 ? 'good' : G.riskIndex < 60 ? 'warn' : 'bad');

  // Update Risk Value
  document.getElementById('gRisk').textContent = G.riskIndex.toFixed(0);
  document.getElementById('fillRisk').style.width = G.riskIndex + '%';
}

function colorKPI(id, status) {
  const el = document.getElementById(id);
  el.style.borderColor = status === 'good' ? 'rgba(16,185,129,0.5)' : status === 'warn' ? 'rgba(245,158,11,0.5)' : 'rgba(239,68,68,0.5)';
}

// ===================== RENDER COUNTRY PANEL =====================
function renderCountryPanel() {
  const pName = MP.active ? ` (${MP.players[MP.currentIndex].name})` : '';
  document.getElementById('countryName').innerHTML = `${G.scenario.icon} ${G.scenario.name}${pName}`;
  document.getElementById('gameYear').textContent = G.year;
  document.getElementById('gameGDP').textContent = '$' + G.gdp.toFixed(1) + 'T';
  document.getElementById('gameDebt').textContent = G.debt.toFixed(1) + '%';
  document.getElementById('gameReserve').textContent = '$' + G.reserves.toFixed(1) + 'B';
  document.getElementById('gameTurn').textContent = G.turn;
  document.getElementById('gameScore').textContent = G.score.toLocaleString('tr-TR');

  // Approval ring
  const pct = clamp(G.approval, 0, 100);
  document.getElementById('approvalText').textContent = Math.round(pct) + '%';
  const circumference = 2 * Math.PI * 40;
  const offset = circumference * (1 - pct / 100);
  document.getElementById('approvalCircle').style.strokeDashoffset = offset;
  document.getElementById('approvalCircle').style.stroke =
    pct > 60 ? '#10b981' : pct > 35 ? '#f59e0b' : '#ef4444';
  document.getElementById('approvalText').style.color =
    pct > 60 ? '#10b981' : pct > 35 ? '#f59e0b' : '#ef4444';
}

function renderGroupSupport() {
  const gr = G.groups;
  const updateBar = (id, val) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.width = clamp(val, 5, 100) + '%';
    el.style.backgroundColor = val > 65 ? '#10b981' : val > 35 ? '#f59e0b' : '#ef4444';
  };
  updateBar('gsYouth', gr.youth);
  updateBar('gsRetirees', gr.retirees);
  updateBar('gsWorkers', gr.workers);
  updateBar('gsEmployers', gr.employers);
  updateBar('gsMiddle', gr.middle);
}

// ===================== OBJECTIVES =====================
function checkObjectives() {
  if (!G.scenario) return;
  G.scenario.objectives.forEach(obj => {
    setObj(obj.id, obj.check(G), obj.text);
  });
}

function setObj(id, done, text) {
  const el = document.getElementById(id);
  if (!el) return;
  el.className = 'obj' + (done ? ' done' : '');
  const header = el.querySelector('.obj-header');
  const progress = el.querySelector('.obj-progress-fill');
  
  if (header) header.innerHTML = `<span class="obj-icon">${done ? '✅' : '🔴'}</span> ${text}`;
  
  // Progress bar logic based on target
  let pct = 0;
  if (id === 'obj1') pct = clamp((50 - G.inflation) / (50 - 10) * 100, 0, 100);
  if (id === 'obj2') pct = clamp((20 - G.unemployment) / (20 - 5) * 100, 0, 100);
  if (id === 'obj3') pct = clamp((G.growth / 4) * 100, 0, 100);
  if (id === 'obj4') pct = G.happiness;
  
  if (progress) progress.style.width = (done ? 100 : pct) + '%';
}

function resetObjectivesUI() {
  if (!G.scenario) return;
  G.scenario.objectives.forEach(obj => {
    const el = document.getElementById(obj.id);
    if (!el) return;
    el.className = 'obj';
    el.innerHTML = `<span class="obj-icon">🔴</span> ${obj.text}`;
  });
}

// ===================== NEWS FEED =====================
function addNews(text, type = 'normal') {
  const feed = document.getElementById('newsFeed');
  const item = document.createElement('div');
  item.className = `news-item ${type}`;
  item.innerHTML = `<span class="news-date">${G.year} – Tur ${G.turn}</span><p>${text}</p>`;
  feed.insertBefore(item, feed.firstChild);
}

function generateTurnNews(prev) {
  const feed = document.getElementById('newsFeed');
  if (!prev) return;

  const diff = (key) => (G[key] - prev[key]);
  const formatDiff = (d, unit = '%') => `<span class="${d >= 0 ? (unit==='B₺'?'good':'bad') : (unit==='B₺'?'bad':'good')}">${d >= 0 ? '+' : ''}${d.toFixed(1)}${unit}</span>`;
  const formatDiffInverse = (d, unit = '%') => `<span class="${d >= 0 ? 'good' : 'bad'}">${d >= 0 ? '+' : ''}${d.toFixed(1)}${unit}</span>`;

  // Create a summary of main decisions
  const decisions = [];
  if (Math.abs(prev.interest - G.interest) > 1) decisions.push(`Faiz %${G.interest}'e ${G.interest > prev.interest ? 'çıkarıldı' : 'indirildi'}`);
  if (Math.abs(prev.tax - G.tax) > 1) decisions.push(`Vergi %${G.tax}'e ${G.tax > prev.tax ? 'çekildi' : 'düşürüldü'}`);
  if (Math.abs(prev.spending - G.spending) > 1) decisions.push(`Harcama %${G.spending}'e ${G.spending > prev.spending ? 'artırıldı' : 'kısıldı'}`);
  if (Math.abs(prev.money - G.money) > 1) decisions.push(`Para arzı %${G.money}'e ${G.money > prev.money ? 'çıkarıldı' : 'çekildi'}`);

  let reportHtml = `
    <div class="report-box">
      <div class="report-title">📊 Tur Sonu Analiz Raporu</div>
      
      <div class="report-decisions">
        <b>Kararlarınız:</b> ${decisions.join(', ') || 'Politikalarda büyük değişiklik yapılmadı.'}
      </div>

      <div class="report-item">
        <div class="ri-main"><b>Enflasyon:</b> ${formatDiff(diff('inflation'))}</div>
        <div class="ri-causal"><small><b>Sebep:</b> ${G.lastReport.inflation.join(' ') || 'Fiyat istikrarı korunuyor.'}</small></div>
      </div>

      <div class="report-item">
        <div class="ri-main"><b>İşsizlik:</b> ${formatDiff(diff('unemployment'))}</div>
        <div class="ri-causal"><small><b>Sebep:</b> ${G.lastReport.unemployment.join(' ') || 'İstihdam piyasası stabil.'}</small></div>
      </div>

      <div class="report-item">
        <div class="ri-main"><b>Büyüme:</b> ${formatDiffInverse(diff('growth'))}</div>
        <div class="ri-causal"><small><b>Sebep:</b> ${G.lastReport.growth.join(' ') || 'Büyüme trendi devam ediyor.'}</small></div>
      </div>

      <div class="report-item">
        <div class="ri-main"><b>Refah:</b> ${formatDiffInverse(diff('happiness'))}</div>
        <div class="ri-causal"><small><b>Sebep:</b> ${G.lastReport.happiness.join(' ') || 'Halkın refah düzeyinde değişim yok.'}</small></div>
      </div>

      <div class="report-item">
        <div class="ri-main"><b>Bütçe:</b> ${formatDiffInverse(diff('budget'), ' B₺')}</div>
        <div class="ri-causal"><small><b>Sebep:</b> ${G.lastReport.budget.join(' ') || 'Mali disiplin korunuyor.'}</small></div>
      </div>

      <div class="report-item">
        <div class="ri-main"><b>Risk Endeksi:</b> ${formatDiff(diff('riskIndex'), '')}</div>
        <div class="ri-causal"><small><b>Sebep:</b> ${G.lastReport.risk.join(' ') || 'İstikrar devam ediyor.'}</small></div>
      </div>
    </div>

    <!-- Politika Etki Özeti -->
    ${generatePolicyImpactReport(prev, G)}
  `;

  addNews(reportHtml, 'report');
}

function classifyPolicyDirection(p, c) {
  let monetary = "Nötr Para Politikası";
  if (c.interest > p.interest + 2 && c.money < p.money) monetary = "Sıkı Para Politikası";
  else if (c.interest < p.interest - 2 && c.money > p.money) monetary = "Gevşek Para Politikası";
  else if (c.interest > p.interest + 5) monetary = "Şahin Para Politikası";
  else if (c.interest < p.interest - 5) monetary = "Güvercin Para Politikası";

  let fiscal = "Dengeli Maliye Politikası";
  if (c.spending > p.spending + 2 && c.tax < p.tax) fiscal = "Genişletici Maliye Politikası";
  else if (c.spending < p.spending - 2 && c.tax > p.tax) fiscal = "Sıkı Maliye Politikası (Kemer Sıkma)";
  else if (c.spending > p.spending + 5) fiscal = "Kamu Odaklı Genişleme";
  else if (c.tax > p.tax + 5) fiscal = "Yüksek Vergi Disiplini";

  return { monetary, fiscal };
}

function generatePolicyImpactReport(p, c) {
  const dirs = classifyPolicyDirection(p, c);
  
  // Predict impacts based on directions
  let impacts = [];
  if (dirs.monetary.includes("Sıkı") || dirs.monetary.includes("Şahin")) {
    impacts.push({ label: "Enflasyon", effect: "Düşüş Beklentisi", icon: "📉", type: "good" });
    impacts.push({ label: "Büyüme", effect: "Yavaşlama Riski", icon: "🐢", type: "warn" });
  } else if (dirs.monetary.includes("Gevşek") || dirs.monetary.includes("Güvercin")) {
    impacts.push({ label: "Enflasyon", effect: "Yükseliş Riski", icon: "🔥", type: "bad" });
    impacts.push({ label: "Yatırım", effect: "Canlanma Beklentisi", icon: "🚀", type: "good" });
  }

  if (dirs.fiscal.includes("Genişletici") || dirs.fiscal.includes("Kamu")) {
    impacts.push({ label: "İşsizlik", effect: "Düşüş Beklentisi", icon: "👷", type: "good" });
    impacts.push({ label: "Bütçe", effect: "Açık Riski", icon: "💸", type: "bad" });
  } else if (dirs.fiscal.includes("Sıkı") || dirs.fiscal.includes("Disiplini")) {
    impacts.push({ label: "Bütçe", effect: "Dengelenme", icon: "⚖️", type: "good" });
    impacts.push({ label: "Halk Desteği", effect: "Düşüş Riski", icon: "🙁", type: "bad" });
  }

  let impactsHtml = impacts.map(i => `
    <div class="impact-item ${i.type}">
      <span class="ii-icon">${i.icon}</span>
      <span class="ii-label">${i.label}:</span>
      <span class="ii-effect">${i.effect}</span>
    </div>
  `).join('');

  return `
    <div class="policy-impact-box">
      <div class="report-title">🎯 Politika Etki Özeti</div>
      <div class="policy-directions">
        <div class="pd-tag monetary">${dirs.monetary}</div>
        <div class="pd-tag fiscal">${dirs.fiscal}</div>
      </div>
      
      <div class="impact-grid">
        <div class="impact-col">
          <div class="ic-title">Kısa Vade (1-2 Tur)</div>
          <p>Yaptığınız değişiklikler piyasada anlık likidite değişimlerine neden olacak.</p>
        </div>
        <div class="impact-col">
          <div class="ic-title">Orta/Uzun Vade</div>
          <p>Yapısal dengeler (Borç/GSYİH ve Potansiyel Büyüme) bu patikada şekillenecek.</p>
        </div>
      </div>

      <div class="expected-effects">
        <div class="ee-title">Beklenen Gösterge Etkileri</div>
        <div class="ii-container">${impactsHtml || '<p style="font-size:0.75rem; color:var(--text2);">Belirgin bir politika değişimi saptanmadı.</p>'}</div>
      </div>
    </div>
  `;
}

// ===================== HISTORY & CHARTS =====================
function pushHistory() {
  const h = G.history;
  h.inflation.push(parseFloat(G.inflation.toFixed(1)));
  h.unemployment.push(parseFloat(G.unemployment.toFixed(1)));
  h.growth.push(parseFloat(G.growth.toFixed(1)));
  h.budget.push(parseFloat(G.budget.toFixed(0)));
  h.happiness.push(parseFloat(G.happiness.toFixed(1)));
  h.interest.push(G.interest);
  h.exchangeRate.push(parseFloat(G.exchangeRate.toFixed(2)));
  h.debt.push(parseFloat(G.debt.toFixed(1)));
  h.reserves.push(parseFloat(G.reserves.toFixed(1)));
  h.investment.push(parseFloat(G.investment.toFixed(1)));
  
  // Groups
  h.youth.push(Math.round(G.groups.youth));
  h.retirees.push(Math.round(G.groups.retirees));
  h.workers.push(Math.round(G.groups.workers));
  h.employers.push(Math.round(G.groups.employers));
  h.middle.push(Math.round(G.groups.middle));

  h.health.push(G.health);
  h.socialSupport.push(G.socialSupport);
  h.risk.push(parseFloat(G.riskIndex.toFixed(1)));
}

let charts = {};

// ─────────────────────────────────────────────────────
// CHART HELPERS
// ─────────────────────────────────────────────────────
const CHART_OPTS = (xLabel, yLabel) => ({
  responsive: true,
  maintainAspectRatio: true,
  plugins: {
    legend: { labels: { color: '#94a3b8', font: { family: 'Inter', size: 11 }, boxWidth: 12 } }
  },
  scales: {
    x: { title: { display: true, text: xLabel, color: '#64748b', font: { size: 10 } },
         ticks: { color: '#64748b', font: { size: 10 } },
         grid: { color: 'rgba(255,255,255,0.05)' } },
    y: { title: { display: true, text: yLabel, color: '#64748b', font: { size: 10 } },
         ticks: { color: '#64748b', font: { size: 10 } },
         grid: { color: 'rgba(255,255,255,0.05)' } }
  }
});

function mkChart(id, type, data, opts) {
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart(document.getElementById(id).getContext('2d'), { type, data, options: opts });
}

// ─────────────────────────────────────────────────────
// HISTORY CHARTS (tarihçe)
// ─────────────────────────────────────────────────────
function renderHistoryCharts() {
  const labels = G.history.inflation.map((_, i) => `T${i + 1}`);

  const histDefs = [
    { id: 'chartInflation',
      datasets: [
        { label: 'Enflasyon (%)', data: G.history.inflation, borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,0.12)', tension: 0.4, fill: true },
        { label: 'Faiz (%)',      data: G.history.interest,  borderColor: '#6366f1', backgroundColor: 'rgba(99,102,241,0.08)', tension: 0.4 },
      ]},
    { id: 'chartGrowth',
      datasets: [
        { label: 'Büyüme (%)',   data: G.history.growth,       borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.12)', tension: 0.4, fill: true },
        { label: 'İşsizlik (%)',   data: G.history.unemployment, borderColor: '#f59e0b', tension: 0.4 },
      ]},
    { id: 'chartBudget',
      datasets: [
        { label: 'Rezerv ($B)', data: G.history.reserves, borderColor: '#06b6d4', backgroundColor: 'rgba(6,182,212,0.12)', tension: 0.4, fill: true },
        { label: 'Bütçe (B₺)',   data: G.history.budget,   borderColor: '#3b82f6', tension: 0.4 },
      ]},
    { id: 'chartHappiness',
      datasets: [
        { label: 'Halk Desteği', data: G.history.happiness, borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.12)', tension: 0.4, fill: true },
        { label: 'Kur (USD/TRY)', data: G.history.exchangeRate, borderColor: '#a855f7', tension: 0.4 },
      ]},
  ];

  histDefs.forEach(def => {
    const ctx = document.getElementById(def.id);
    if (ctx) {
      mkChart(def.id, 'line', { labels, datasets: def.datasets }, CHART_OPTS('Tur', 'Değer'));
    }
  });
}

// ─────────────────────────────────────────────────────
// NEW ANALYTICS CHARTS
// ─────────────────────────────────────────────────────

function renderBudgetDistribution() {
  const data = {
    labels: ['Eğitim', 'Enerji', 'Savunma', 'Sağlık', 'Sosyal Destek', 'Diğer Harcamalar'],
    datasets: [{
      data: [G.education, G.energy, G.defense, G.health, G.socialSupport, 10],
      backgroundColor: ['#3b82f6', '#fbbf24', '#94a3b8', '#ec4899', '#8b5cf6', '#475569'],
      borderWidth: 0
    }]
  };
  mkChart('chartBudgetDist', 'doughnut', data, {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'right', labels: { color: '#94a3b8', font: { size: 10 } } }
    }
  });
}

function renderSocialAnalysis() {
  const data = {
    labels: ['Gençler', 'Emekliler', 'İşçiler', 'İşverenler', 'Orta Sınıf'],
    datasets: [{
      label: 'Memnuniyet (%)',
      data: [G.groups.youth, G.groups.retirees, G.groups.workers, G.groups.employers, G.groups.middle],
      backgroundColor: 'rgba(139, 92, 246, 0.2)',
      borderColor: '#8b5cf6',
      pointBackgroundColor: '#8b5cf6'
    }]
  };
  mkChart('chartSocialGroups', 'radar', data, {
    scales: {
      r: {
        angleLines: { color: 'rgba(255,255,255,0.1)' },
        grid: { color: 'rgba(255,255,255,0.1)' },
        pointLabels: { color: '#94a3b8', font: { size: 10 } },
        ticks: { display: false },
        min: 0, max: 100
      }
    },
    plugins: { legend: { display: false } }
  });
}

function renderPhillipsCurve() {
  const dataPoints = G.history.unemployment.map((u, i) => ({
    x: u,
    y: G.history.inflation[i]
  }));

  mkChart('chartPhillips', 'scatter', {
    datasets: [{
      label: 'Tarihsel Yolculuk',
      data: dataPoints,
      borderColor: '#f43f5e',
      backgroundColor: 'rgba(244, 63, 94, 0.5)',
      showLine: true,
      tension: 0.4,
      pointRadius: 5
    }]
  }, CHART_OPTS('İşsizlik (%)', 'Enflasyon (%)'));
}

// ─────────────────────────────────────────────────────
// IS-LM CHART
// ─────────────────────────────────────────────────────
function renderISLM() {
  // Model: Y = 50..200 (Milli Gelir endeksi)
  // IS:  r = ISintercept - IS_slope * Y   (kamu harcaması IS'i sağa/yukarı, vergi IS'i sola kaydırır)
  // LM:  r = LMintercept + LM_slope * Y   (para arzı LM'i aşağıya/sağa, faiz LM'i yukarı kaydırır)

  const Y = Array.from({length: 31}, (_, i) => 50 + i * 5); // 50..200

  // IS parametreleri
  const IS_intercept = 60 + (G.spending - 30) * 0.8 - (G.tax - 25) * 0.5;
  const IS_slope     = 0.22;
  const isData = Y.map(y => ({ x: y, y: Math.max(0, IS_intercept - IS_slope * y) }));

  // LM parametreleri
  const LM_intercept = G.interest * 0.6 - (G.money - 20) * 0.4;
  const LM_slope     = 0.18;
  const lmData = Y.map(y => ({ x: y, y: Math.max(0, LM_intercept + LM_slope * y) }));

  // Denge: IS_intercept - k*Y = LM_intercept + m*Y  →  Y* = (IS_int - LM_int)/(k+m)
  const Ystar = clamp((IS_intercept - LM_intercept) / (IS_slope + LM_slope), 55, 195);
  const Rstar = clamp(IS_intercept - IS_slope * Ystar, 2, 80);

  // Durum açıklaması
  let effects = '';
  if (G.spending > 45)
    effects += `<div class="effect-row"><span class="er-icon">➡️</span><span class="er-text"><b>IS sağa kayıyor</b> — yüksek kamu harcaması talebi artırıyor, denge geliri yükseldi</span></div>`;
  else if (G.spending < 20)
    effects += `<div class="effect-row"><span class="er-icon">⬅️</span><span class="er-text"><b>IS sola kayıyor</b> — düşük harcama talebi daralttı</span></div>`;
  if (G.money < 15)
    effects += `<div class="effect-row"><span class="er-icon">⬆️</span><span class="er-text"><b>LM yukarı kayıyor</b> — sıkı para politikası faizleri yükseltiyor</span></div>`;
  else if (G.money > 45)
    effects += `<div class="effect-row"><span class="er-icon">⬇️</span><span class="er-text"><b>LM aşağı kayıyor</b> — para arzı genişlemesi faizleri düşürüyor</span></div>`;
  if (!effects)
    effects = `<div class="effect-row"><span class="er-icon">⚖️</span><span class="er-text"><b>Denge konumunda</b> — IS-LM kesişimi stabil</span></div>`;

  document.getElementById('effectsISLM').innerHTML = effects;
  document.getElementById('statsISLM').textContent =
    `Y* = ${Ystar.toFixed(0)}  |  r* = ${Rstar.toFixed(1)}%`;

  mkChart('chartISLM', 'scatter', {
    datasets: [
      { label: 'IS Eğrisi', data: isData,  borderColor: '#3b82f6',  backgroundColor: 'rgba(59,130,246,0.0)',  showLine: true, tension: 0.3, pointRadius: 0, borderWidth: 2.5 },
      { label: 'LM Eğrisi', data: lmData,  borderColor: '#10b981',  backgroundColor: 'rgba(16,185,129,0.0)',  showLine: true, tension: 0.3, pointRadius: 0, borderWidth: 2.5 },
      { label: 'Denge (Y*, r*)', data: [{ x: Ystar, y: Rstar }],
        borderColor: '#f59e0b', backgroundColor: '#f59e0b', pointRadius: 8, pointStyle: 'circle' },
    ]
  }, { ...CHART_OPTS('Milli Gelir (Y)', 'Faiz Oranı r (%)'),
       scales: {
         x: { ...CHART_OPTS('Milli Gelir (Y)','').scales.x, min: 50, max: 200 },
         y: { ...CHART_OPTS('','Faiz Oranı r (%)').scales.y, min: 0, max: 80 }
       }});
}

// ─────────────────────────────────────────────────────
// AD-AS CHART
// ─────────────────────────────────────────────────────
function renderADAS() {
  // P = Fiyat düzeyi (0..200), Y = Reel çıktı endeksi
  const P = Array.from({length: 41}, (_, i) => 10 + i * 5);

  // AD: Y = ADintercept - AD_slope * P  (genişletici politika AD'yi sağa kaydırır)
  const AD_intercept = 200 + (G.spending - 30) * 1.5 - (G.tax - 25) * 0.8 + (G.money - 20) * 0.6 - (G.interest - 40) * 0.5;
  const AD_slope     = 0.7;
  const adData = P.map(p => ({ x: Math.max(30, AD_intercept - AD_slope * p), y: p }));

  // SRAS: Y = SRAS_intercept + SRAS_slope * P  (arz şokuyla sola kayar)
  const SRAS_intercept = 60 - G.unemployment * 2;
  const SRAS_slope     = 0.55;
  const srasData = P.map(p => ({ x: Math.max(20, SRAS_intercept + SRAS_slope * p), y: p }));

  // LRAS: dikey çizgi  Y_potential = 130
  const Y_pot = 130;
  const lrasData = [{ x: Y_pot, y: 10 }, { x: Y_pot, y: 210 }];

  // Denge: AD=SRAS  →  AD_int - k*P = SRAS_int + m*P  →  P* = (AD_int - SRAS_int)/(k+m)
  const Pstar = clamp((AD_intercept - SRAS_intercept) / (AD_slope + SRAS_slope), 15, 195);
  const Ystar_ADAS = clamp(AD_intercept - AD_slope * Pstar, 30, 195);

  const infGap = Ystar_ADAS > Y_pot ? 'Enflasyonist açık' : 'Deflatif açık (yavaşlama)';

  let effects = '';
  if (G.spending > 45 || G.money > 45)
    effects += `<div class="effect-row"><span class="er-icon">➡️</span><span class="er-text"><b>AD sağa kayıyor</b> — genişletici politika talebi artırıyor, P* yükseliyor</span></div>`;
  if (G.interest > 55)
    effects += `<div class="effect-row"><span class="er-icon">⬅️</span><span class="er-text"><b>AD sola kayıyor</b> — yüksek faiz yatırımı kısıtlıyor</span></div>`;
  if (Ystar_ADAS > Y_pot + 10)
    effects += `<div class="effect-row"><span class="er-icon">🔥</span><span class="er-text"><b>Enflasyonist açık</b> — Y* > Y_potansiyel, fiyatlar yükselme baskısında</span></div>`;
  else if (Ystar_ADAS < Y_pot - 10)
    effects += `<div class="effect-row"><span class="er-icon">❄️</span><span class="er-text"><b>Resesyonist açık</b> — Y* < Y_potansiyel, eksik kapasite var</span></div>`;
  if (!effects)
    effects = `<div class="effect-row"><span class="er-icon">⚖️</span><span class="er-text"><b>Potansiyel çıktıya yakın</b> — ekonomi dengede seyrediyor</span></div>`;

  document.getElementById('effectsADAS').innerHTML = effects;
  document.getElementById('statsADAS').textContent =
    `P* = ${Pstar.toFixed(0)}  |  Y* = ${Ystar_ADAS.toFixed(0)}  |  ${infGap}`;

  mkChart('chartADAS', 'scatter', {
    datasets: [
      { label: 'AD (Toplam Talep)', data: adData,  borderColor: '#a855f7', backgroundColor: 'transparent', showLine: true, tension: 0.3, pointRadius: 0, borderWidth: 2.5 },
      { label: 'SRAS (Kısa Dönem Arz)', data: srasData, borderColor: '#f97316', backgroundColor: 'transparent', showLine: true, tension: 0.3, pointRadius: 0, borderWidth: 2.5 },
      { label: 'LRAS (Uzun Dönem)',  data: lrasData, borderColor: '#94a3b8', backgroundColor: 'transparent', showLine: true, pointRadius: 0, borderWidth: 2, borderDash: [6,4] },
      { label: 'Denge',  data: [{ x: Ystar_ADAS, y: Pstar }], borderColor: '#fbbf24', backgroundColor: '#fbbf24', pointRadius: 8 },
    ]
  }, { ...CHART_OPTS('Reel Çıktı (Y)', 'Fiyat Düzeyi (P)'),
       scales: {
         x: { ...CHART_OPTS('Reel Çıktı (Y)','').scales.x, min: 20, max: 220 },
         y: { ...CHART_OPTS('','Fiyat Düzeyi (P)').scales.y, min: 10, max: 210 }
       }});
}

// ─────────────────────────────────────────────────────
// BP EĞRİSİ (Mundell-Fleming)
// ─────────────────────────────────────────────────────
function renderBP() {
  const Y = Array.from({length: 31}, (_, i) => 50 + i * 5);

  // IS parametreleri (mal piyasası)
  const IS_intercept = 60 + (G.spending - 30) * 0.8 - (G.tax - 25) * 0.5;
  const isData = Y.map(y => ({ x: y, y: Math.max(0, IS_intercept - 0.22 * y) }));

  // LM parametreleri (para piyasası)
  const LM_intercept = G.interest * 0.6 - (G.money - 20) * 0.4;
  const lmData = Y.map(y => ({ x: y, y: Math.max(0, LM_intercept + 0.18 * y) }));

  // BP eğrisi: cari açık büyüdükçe sermaye girişi gerektiren faiz artar
  // BP: r = BP_intercept + BP_slope * Y  (ticaret açığı arttıkça steeper)
  // Cari denge terimleri: vergi arttı → ithalat düşer → BP yataylaşır
  const BP_intercept = 5 - (G.tax - 25) * 0.2;
  const BP_slope     = 0.14 + (G.spending - 30) * 0.002;
  const bpData = Y.map(y => ({ x: y, y: clamp(BP_intercept + BP_slope * y, 0, 80) }));

  // IS-LM dengesi
  const Ystar = clamp((IS_intercept - LM_intercept) / (0.22 + 0.18), 55, 195);
  const Rstar = clamp(IS_intercept - 0.22 * Ystar, 2, 80);
  const BPstar = clamp(BP_intercept + BP_slope * Ystar, 0, 80);
  const externalBalance = Rstar > BPstar ? 'Sermaye girişi (fazla)' : 'Sermaye çıkışı (açık)';

  let effects = '';
  if (G.spending > 45)
    effects += `<div class="effect-row"><span class="er-icon">↗️</span><span class="er-text"><b>Kamu harcaması arttı</b> — ithalat yükseliyor, BP sağa kayıyor (ödemeler açığı riski)</span></div>`;
  if (G.interest > 55)
    effects += `<div class="effect-row"><span class="er-icon">💹</span><span class="er-text"><b>Yüksek faiz</b> — yabancı sermaye çekiyor, döviz değer kazanıyor</span></div>`;
  if (Rstar > BPstar + 5)
    effects += `<div class="effect-row"><span class="er-icon">✅</span><span class="er-text"><b>Denge BP'nin üstünde</b> — ödemeler fazlası, sermaye girişi güçlü</span></div>`;
  else if (Rstar < BPstar - 5)
    effects += `<div class="effect-row"><span class="er-icon">⚠️</span><span class="er-text"><b>Denge BP'nin altında</b> — ödemeler açığı, sermaye kaçışı riski</span></div>`;
  if (!effects)
    effects = `<div class="effect-row"><span class="er-icon">⚖️</span><span class="er-text"><b>IS-LM-BP yakın kesişiyor</b> — açık ekonomi dengesi stabil</span></div>`;

  document.getElementById('effectsBP').innerHTML = effects;
  document.getElementById('statsBP').textContent =
    `Y* = ${Ystar.toFixed(0)}  |  r* = ${Rstar.toFixed(1)}%  |  ${externalBalance}`;

  mkChart('chartBP', 'scatter', {
    datasets: [
      { label: 'IS',  data: isData, borderColor: '#3b82f6',  backgroundColor: 'transparent', showLine: true, tension: 0.3, pointRadius: 0, borderWidth: 2 },
      { label: 'LM',  data: lmData, borderColor: '#10b981',  backgroundColor: 'transparent', showLine: true, tension: 0.3, pointRadius: 0, borderWidth: 2 },
      { label: 'BP',  data: bpData, borderColor: '#06b6d4',  backgroundColor: 'transparent', showLine: true, tension: 0.2, pointRadius: 0, borderWidth: 2.5, borderDash: [5,3] },
      { label: 'IS-LM Dengesi', data: [{ x: Ystar, y: Rstar }], borderColor: '#fbbf24', backgroundColor: '#fbbf24', pointRadius: 8 },
    ]
  }, { ...CHART_OPTS('Milli Gelir (Y)', 'Faiz Oranı r (%)'),
       scales: {
         x: { ...CHART_OPTS('Milli Gelir (Y)','').scales.x, min: 50, max: 200 },
         y: { ...CHART_OPTS('','Faiz Oranı r (%)').scales.y, min: 0, max: 80 }
       }});
}

// ─────────────────────────────────────────────────────
// BÜTÇE DOĞRUSU
// ─────────────────────────────────────────────────────
function renderBudgetLine() {
  // Yatay: Kamu Harcaması (G endeksi 0..100)
  // Dikey: Vergi Geliri   (T endeksi 0..100)
  const range = Array.from({length: 11}, (_, i) => i * 10);

  // Denge çizgisi: T = G  (45 derece)
  const balanceLine = range.map(g => ({ x: g, y: g }));

  // Mevcut konum
  const G_now = clamp((G.spending / 70) * 100, 5, 95);
  const T_now = clamp((G.tax / 60) * 100, 5, 95);

  // Mevcut harcama eğrisi (dikey çizgi = sabit harcama seviyesinde bütçe açığı/fazlası gösteren yatay çizgi)
  const currentG_line = [{ x: G_now, y: 0 }, { x: G_now, y: 100 }];
  const currentT_line = [{ x: 0, y: T_now }, { x: 100, y: T_now }];

  const surplus = T_now > G_now;
  const gap = Math.abs(T_now - G_now).toFixed(1);
  const status = surplus ? `Bütçe Fazlası (${gap} birim)` : `Bütçe Açığı (${gap} birim)`;

  let effects = '';
  if (T_now > G_now + 10)
    effects += `<div class="effect-row"><span class="er-icon">✅</span><span class="er-text"><b>Bütçe fazlası bölgesinde</b> — Vergi geliri harcamayı aşıyor, borç azalıyor</span></div>`;
  else if (G_now > T_now + 10)
    effects += `<div class="effect-row"><span class="er-icon">🔴</span><span class="er-text"><b>Bütçe açığı bölgesinde</b> — Harcamalar geliri aşıyor, kamu borcu artıyor</span></div>`;
  else
    effects += `<div class="effect-row"><span class="er-icon">⚖️</span><span class="er-text"><b>Dengeye yakın</b> — Vergi geliri ile harcamalar birbirine yakın</span></div>`;

  if (G.spending > 50)
    effects += `<div class="effect-row"><span class="er-icon">⬆️</span><span class="er-text"><b>Harcama yüksek</b> — noktanız doğrunun altında (açık bölgesi)</span></div>`;
  if (G.tax > 45)
    effects += `<div class="effect-row"><span class="er-icon">💰</span><span class="er-text"><b>Vergi yüksek</b> — gelirler artıyor, noktanız doğrunun üstüne taşındı</span></div>`;

  document.getElementById('effectsBudgetLine').innerHTML = effects;
  document.getElementById('statsBudgetLine').textContent =
    `G = ${G_now.toFixed(0)}  |  T = ${T_now.toFixed(0)}  |  ${status}`;

  // Shaded regions
  mkChart('chartBudgetLine', 'scatter', {
    datasets: [
      { label: 'Denge (T=G)',            data: balanceLine,    borderColor: '#94a3b8', backgroundColor: 'transparent', showLine: true, pointRadius: 0, borderWidth: 2, borderDash: [8,4] },
      { label: 'Harcama (G)',            data: currentG_line, borderColor: 'rgba(239,68,68,0.5)',  backgroundColor: 'transparent', showLine: true, pointRadius: 0, borderWidth: 1.5, borderDash: [4,3] },
      { label: 'Gelir (T)',              data: currentT_line, borderColor: 'rgba(16,185,129,0.5)', backgroundColor: 'transparent', showLine: true, pointRadius: 0, borderWidth: 1.5, borderDash: [4,3] },
      { label: `Mevcut Konum (G=${G_now.toFixed(0)}, T=${T_now.toFixed(0)})`,
        data: [{ x: G_now, y: T_now }],  borderColor: '#fbbf24', backgroundColor: surplus ? 'rgba(16,185,129,0.9)' : 'rgba(239,68,68,0.9)', pointRadius: 10, pointStyle: 'rectRot' },
    ]
  }, { ...CHART_OPTS('Kamu Harcaması (G)', 'Vergi Geliri (T)'),
       scales: {
         x: { ...CHART_OPTS('Kamu Harcaması (G)','').scales.x, min: 0, max: 100 },
         y: { ...CHART_OPTS('','Vergi Geliri (T)').scales.y, min: 0, max: 100 }
       }});
}

// ─────────────────────────────────────────────────────
// ARZ-TALEP GRAFİĞİ (Supply & Demand)
// ─────────────────────────────────────────────────────
function renderSupplyDemand() {
  // Q = miktar endeksi (0..100), P = fiyat endeksi (0..100)
  const Q = Array.from({length: 21}, (_, i) => i * 5); // 0..100

  // ── TEMEL EĞRİLER ──
  // Talep (D): P = D_intercept - D_slope * Q  (negatif eğimli)
  // Faiz arttı → kredi pahalandı → talep azalır → D sola kayar
  // Para arzı arttı → harcanabilir gelir artar → D sağa kayar
  // Kamu harcaması arttı → AD etkisi → D sağa kayar
  const D_base = 90;
  const D_slope = 0.8;
  const demandData = Q.map(q => ({ x: q, y: Math.max(0, D_base - D_slope * q) }));

  // Arz (S): P = S_intercept + S_slope * Q  (pozitif eğimli)
  // Faiz arttı → üretim maliyeti artar → S sola kayar (intercept artar)
  // Para arzı azaldı → deflasyon baskısı → S yataylaşır
  // Vergi arttı → üretim maliyeti artar → S sola kayar
  const S_base = 10;
  const S_slope = 0.8;
  const supplyData = Q.map(q => ({ x: q, y: Math.min(100, S_base + S_slope * q) }));

  // ── POLİTİKA BAZLI KAYDIRICIlar ──
  // Talep kaydırıcı D' : para arzı ve kamu harcaması etkisi
  const demandShift = (G.money - 20) * 0.25 + (G.spending - 30) * 0.2 - (G.interest - 40) * 0.15;
  const D2_base = clamp(D_base + demandShift, 50, 130);
  const demandShiftData = Q.map(q => ({ x: q, y: Math.max(0, Math.min(100, D2_base - D_slope * q)) }));

  // Arz kaydırıcı S' : vergi ve faiz maliyet etkisi
  const supplyShift = (G.tax - 25) * 0.3 + (G.interest - 40) * 0.2;
  const S2_base = clamp(S_base + supplyShift, 0, 40);
  const supplyShiftData = Q.map(q => ({ x: q, y: Math.min(100, S2_base + S_slope * q) }));

  // ── DENGE NOKTALARI ──
  // D=S: D_base - k*Q = S_base + m*Q → Q* = (D_base - S_base) / (k+m)
  const Qeq  = clamp((D_base  - S_base)  / (D_slope + S_slope), 5, 90);
  const Peq  = clamp(D_base  - D_slope  * Qeq, 5, 95);
  const Qeq2 = clamp((D2_base - S2_base) / (D_slope + S_slope), 5, 90);
  const Peq2 = clamp(D2_base - D_slope  * Qeq2, 5, 95);

  // ── AÇIKLAMA METNİ ──
  let effects = '';
  const dDir = demandShift > 5 ? '➡️' : demandShift < -5 ? '⬅️' : null;
  const sDir = supplyShift > 5 ? '⬅️' : supplyShift < -5 ? '➡️' : null;

  if (dDir === '➡️')
    effects += `<div class="effect-row"><span class="er-icon">➡️</span><span class="er-text"><b>Talep eğrisi sağa kaydı (D→D')</b> — Para arzı veya kamu harcaması arttı; denge fiyatı ve miktar yükseldi</span></div>`;
  else if (dDir === '⬅️')
    effects += `<div class="effect-row"><span class="er-icon">⬅️</span><span class="er-text"><b>Talep eğrisi sola kaydı (D→D')</b> — Yüksek faiz talebi daralttı; denge fiyatı ve miktar geriledi</span></div>`;

  if (sDir === '⬅️')
    effects += `<div class="effect-row"><span class="er-icon">⬅️</span><span class="er-text"><b>Arz eğrisi sola kaydı (S→S')</b> — Yüksek vergi & faiz üretim maliyetini artırdı; fiyat yükseldi, miktar azaldı</span></div>`;
  else if (sDir === '➡️')
    effects += `<div class="effect-row"><span class="er-icon">➡️</span><span class="er-text"><b>Arz eğrisi sağa kaydı (S→S')</b> — Düşük maliyet arzı artırdı; fiyat geriledi, miktar yükseldi</span></div>`;

  if (!effects)
    effects = `<div class="effect-row"><span class="er-icon">⚖️</span><span class="er-text"><b>Denge noktasında</b> — Arz ve talep dengeli, fiyat istikrarlı</span></div>`;

  // Enflasyonist/deflasyonist yorum
  if (Peq2 > Peq + 5)
    effects += `<div class="effect-row"><span class="er-icon">🔥</span><span class="er-text"><b>Fiyat yükselme baskısı</b> — Yeni denge fiyatı P*=${Peq2.toFixed(0)}, enflasyon riski var</span></div>`;
  else if (Peq2 < Peq - 5)
    effects += `<div class="effect-row"><span class="er-icon">❄️</span><span class="er-text"><b>Fiyat düşme baskısı</b> — Yeni denge fiyatı P*=${Peq2.toFixed(0)}, talep daralması riski</span></div>`;

  document.getElementById('effectsSupplyDemand').innerHTML = effects;
  document.getElementById('statsSupplyDemand').innerHTML =
    `P* = ${Peq.toFixed(0)} &nbsp;|&nbsp; Q* = ${Qeq.toFixed(0)}
     &nbsp;&nbsp;<span class="sd-eq-badge">▶ D' P* = ${Peq2.toFixed(0)} | Q* = ${Qeq2.toFixed(0)}</span>`;

  mkChart('chartSupplyDemand', 'scatter', {
    datasets: [
      // Temel Talep (D)
      { label: 'Talep (D)', data: demandData,
        borderColor: '#f59e0b', backgroundColor: 'transparent',
        showLine: true, tension: 0.3, pointRadius: 0, borderWidth: 2.5 },
      // Temel Arz (S)
      { label: 'Arz (S)', data: supplyData,
        borderColor: '#22d3ee', backgroundColor: 'transparent',
        showLine: true, tension: 0.3, pointRadius: 0, borderWidth: 2.5 },
      // Kaydırılmış Talep (D')
      { label: "Talep Kaydırıcı (D')", data: demandShiftData,
        borderColor: '#a855f7', backgroundColor: 'transparent',
        showLine: true, tension: 0.3, pointRadius: 0,
        borderWidth: 2, borderDash: [6, 3] },
      // Kaydırılmış Arz (S')
      { label: "Arz Kaydırıcı (S')", data: supplyShiftData,
        borderColor: '#fb7185', backgroundColor: 'transparent',
        showLine: true, tension: 0.3, pointRadius: 0,
        borderWidth: 2, borderDash: [6, 3] },
      // Temel denge noktası
      { label: 'Denge (D∩S)', data: [{ x: Qeq, y: Peq }],
        borderColor: '#fbbf24', backgroundColor: '#fbbf24',
        pointRadius: 8, pointStyle: 'circle' },
      // Yeni denge noktası
      { label: "Yeni Denge (D'∩S')", data: [{ x: Qeq2, y: Peq2 }],
        borderColor: '#fb923c', backgroundColor: '#fb923c',
        pointRadius: 8, pointStyle: 'rectRot' },
    ]
  }, {
    ...CHART_OPTS('Miktar (Q)', 'Fiyat (P)'),
    plugins: {
      legend: { labels: { color: '#94a3b8', font: { family: 'Inter', size: 10 }, boxWidth: 12 }},
      tooltip: {
        callbacks: {
          label: ctx => `P=${ctx.parsed.y.toFixed(1)}, Q=${ctx.parsed.x.toFixed(1)}`
        }
      }
    },
    scales: {
      x: { ...CHART_OPTS('Miktar (Q)', '').scales.x, min: 0, max: 100 },
      y: { ...CHART_OPTS('', 'Fiyat (P)').scales.y, min: 0, max: 100 }
    }
  });
}

// ─────────────────────────────────────────────────────
// RENDER ALL CHARTS
// ─────────────────────────────────────────────────────
function renderCharts() {
  renderHistoryCharts();
  renderSupplyDemand();
  renderISLM();
  renderADAS();
  renderBP();
  renderBudgetLine();
  
  // New
  renderBudgetDistribution();
  renderSocialAnalysis();
  renderPhillipsCurve();
}

// ===================== GAME OVER =====================
// ===================== MULTIPLAYER LOGIC =====================
let MP = { active: false, players: [], currentIndex: 0, count: 1, sessionData: null };

function setPlayerCount(n) {
  MP.count = n;
  document.querySelectorAll('.mode-btn').forEach((btn, i) => {
    btn.classList.toggle('active', i === n - 1);
  });
  
  const container = document.getElementById('playerNamesInput');
  if (n > 1) {
    container.classList.remove('hidden');
    container.innerHTML = '';
    for (let i = 1; i <= n; i++) {
      container.innerHTML += `
        <div class="p-input-row">
          <label>${i}. Oyuncu Adı</label>
          <input type="text" id="pName${i}" value="Oyuncu ${i}">
        </div>
      `;
    }
  } else {
    container.classList.add('hidden');
  }
}

function startMultiplayerGame() {
  MP.active = MP.count > 1;
  MP.players = [];
  MP.currentIndex = 0;
  
  if (MP.active) {
    for (let i = 1; i <= MP.count; i++) {
      const name = document.getElementById(`pName${i}`).value || `Oyuncu ${i}`;
      MP.players.push({ name, score: 0, gameOver: false });
    }
  } else {
    MP.players.push({ name: 'Oyuncu 1', score: 0 });
  }

  // GENERATE SESSION DATA (Same conditions for all players in this session)
  const sc = SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)];
  const rand = (arr) => arr[0] + Math.random() * (arr[1] - arr[0]);
  
  MP.sessionData = {
    scenario: sc,
    startVals: {
      inflation: rand(sc.start.inflation),
      unemployment: rand(sc.start.unemployment),
      growth: rand(sc.start.growth),
      budget: rand(sc.start.budget),
      happiness: rand(sc.start.happiness),
      reserves: rand(sc.start.reserves || [100, 150]),
      exchangeRate: rand(sc.start.rate || [30, 35])
    },
    eventSchedule: {} // Turn indexing -> Event
  };

  // Pre-generate events for 20 turns
  const tempUsed = new Set();
  for (let t = 3; t <= 20; t++) {
    if (Math.random() < 0.35) {
      const available = EVENTS.filter(e => !tempUsed.has(e.id));
      if (available.length > 0) {
        const ev = available[Math.floor(Math.random() * available.length)];
        MP.sessionData.eventSchedule[t] = ev;
        tempUsed.add(ev.id);
      }
    }
  }

  document.getElementById('gameOverlay').classList.add('hidden');
  initGame();
}

function showSetup() {
  document.getElementById('setupBox').classList.remove('hidden');
  document.getElementById('resultBox').classList.add('hidden');
  document.getElementById('gameOverlay').classList.remove('hidden');
}

// ===================== KESİN OYUNCU GEÇİŞ SİSTEMİ (HARD RESET) =====================

/**
 * Mevcut oyuncunun oyununu bitirir ve sonraki adımı tetikler
 */
function finishCurrentPlayer(isEliminated = false) {
    if (G.runOver) return;
    G.runOver = true;

    const currentPlayer = MP.players[MP.currentIndex];
    const avgGrowth = G.history.growth.reduce((a, b) => a + b, 0) / (G.history.growth.length || 1);
    const avgInf = G.history.inflation.reduce((a, b) => a + b, 0) / (G.history.inflation.length || 1);
    
    currentPlayer.finished = true;
    currentPlayer.isEliminated = isEliminated;
    
    // Final Skor Hesaplama
    let s = G.score;
    if (isEliminated) s = Math.round(s * 0.75);
    currentPlayer.score = Math.max(0, s);
    
    currentPlayer.stats = {
        turn: G.turn,
        growth: avgGrowth,
        inflation: avgInf,
        approval: G.approval
    };

    // Popup Gösterimi ve Callback Ataması
    showGameResultPopup(isEliminated, currentPlayer, avgGrowth, avgInf, () => {
        moveToNextPlayer();
    });
}

/**
 * Sonuç Popup'ı ve UI Reset Hazırlığı
 */
function showGameResultPopup(isEliminated, player, avgGrowth, avgInf, onComplete) {
    // Tüm UI bloklarını hazırla
    document.getElementById('gameOverlay').classList.remove('hidden');
    document.getElementById('resultBox').classList.remove('hidden');
    document.getElementById('setupBox').classList.add('hidden');

    document.getElementById('goEmoji').textContent = isEliminated ? '💥' : '🏆';
    document.getElementById('goTitle').textContent = isEliminated ? 'Yönetimin Sonu' : 'Görev Tamamlandı';
    document.getElementById('goDesc').innerHTML = `
        <b>${player.name}</b> ${G.turn}. turda ${isEliminated ? 'elendi' : 'başarıyla bitirdi'}.<br>
        Skorunuz: <b>${Math.round(player.score).toLocaleString()}</b>
    `;
    document.getElementById('goScore').textContent = Math.round(player.score).toLocaleString();

    // Liderlik tablosu divi varsa içeriği temizle (sıradaki oyuncu gelmeden önce)
    const multiDiv = document.getElementById('multiplayerResults');
    if (multiDiv) multiDiv.classList.add('hidden');

    const btn = document.getElementById('resultMainBtn');
    
    // Sıradaki oyuncu var mı?
    if (MP.active && (MP.currentIndex < MP.count - 1)) {
        btn.textContent = `🚀 Sıradaki Oyuncu: ${MP.players[MP.currentIndex + 1].name}`;
        btn.onclick = (e) => {
            e.preventDefault();
            // Tıklandığında callback çalışır (moveToNextPlayer)
            if (onComplete) onComplete(); 
        };
    } else {
        // Oyun Tamamen Bitti - Sonuç Tablosuna Git
        btn.textContent = MP.active ? '🏆 Liderlik Tablosunu Gör' : '🔄 Tekrar Oyna';
        btn.onclick = (e) => {
            e.preventDefault();
            if (MP.active) showFinalLeaderboard();
            else showSetup();
        };
    }
}

/**
 * HARD RESET: Sonraki Oyuncuya Geç ve Tüm Sistemi Temizle
 */
function moveToNextPlayer() {
    MP.currentIndex++;

    // 1. Oyun Bitiş Kontrolü
    if (MP.currentIndex >= MP.count) {
        showFinalLeaderboard();
        return;
    }

    // 2. TÜM STATE RESETLEMESİ
    G.runOver = false;
    G.turn = 1;
    G.score = 0;
    
    // 3. UI TEMİZLİĞİ
    document.getElementById('resultBox').classList.add('hidden');
    document.getElementById('gameOverlay').classList.add('hidden');
    document.getElementById('newsFeed').innerHTML = '';
    
    // 4. CHART SIFIRLAMA
    Object.values(charts).forEach(c => {
        if (c && typeof c.destroy === 'function') c.destroy();
    });
    charts = {};

    // 5. YENİ OYUNU BAŞLAT (initGame G'yi ve senaryoyu yeniden kurar)
    initGame(); 
    
    // 6. Başlangıç mesajı
    addNews(`🏁 Yeni Yönetim: <b>${MP.players[MP.currentIndex].name}</b> devraldı. Tur 1 Başlıyor!`, 'info');
}

// Global Erişimler
function completePlayerGame(e) { finishCurrentPlayer(e); }
function finishPlayer(e) { finishCurrentPlayer(e); }
function endGame(e) { finishCurrentPlayer(e); }
function goToNextPlayer() { moveToNextPlayer(); }

function showFinalLeaderboard() {
  const multiDiv = document.getElementById('multiplayerResults');
  const playersCopy = [...MP.players].sort((a, b) => (b.score || 0) - (a.score || 0));

  // --- BERABERLİK SİSTEMİ ---
  // 1. En yüksek puanı bul (döngü ile)
  let maxScore = 0;
  for (let i = 0; i < playersCopy.length; i++) {
    if ((playersCopy[i].score || 0) > maxScore) {
      maxScore = playersCopy[i].score || 0;
    }
  }

  // 2. O puanı alan TÜM oyuncuları topla
  let winners = [];
  for (let i = 0; i < playersCopy.length; i++) {
    if ((playersCopy[i].score || 0) === maxScore) {
      winners.push(playersCopy[i]);
    }
  }

  // 3. Beraberlik mi, kazanan mı?
  const isDraw = winners.length > 1;

  document.getElementById('goEmoji').textContent = isDraw ? '🤝' : '🏆';
  document.getElementById('goTitle').textContent = isDraw ? 'BERABERE!' : 'Oyun Tamamlandı!';
  document.getElementById('goScore').textContent = '';

  if (isDraw) {
    const drawNames = [];
    for (let i = 0; i < winners.length; i++) {
      drawNames.push(winners[i].name);
    }
    document.getElementById('goDesc').textContent = 'Berabere: ' + drawNames.join(' & ');
  } else {
    document.getElementById('goDesc').textContent = 'Şampiyon: ' + winners[0].name;
  }

  // 4. Skor tablosunu göster (hidden class'ını kaldır)
  multiDiv.classList.remove('hidden');
  multiDiv.innerHTML = '<h3 style="margin-bottom:12px; color:#93c5fd;">🏅 Final Liderlik Tablosu</h3>';

  for (let i = 0; i < playersCopy.length; i++) {
    const p = playersCopy[i];
    const s = p.stats || { growth: 0, inflation: 0, approval: 0, turn: 0 };

    // Bu oyuncu kazananlar arasında mı?
    let isTopPlayer = false;
    for (let j = 0; j < winners.length; j++) {
      if (winners[j] === p) {
        isTopPlayer = true;
        break;
      }
    }

    let rankLabel;
    if (isDraw && isTopPlayer) {
      rankLabel = '🤝';
    } else if (!isDraw && i === 0) {
      rankLabel = '🏆';
    } else {
      rankLabel = (i + 1) + '.';
    }

    const rowBg = isTopPlayer
      ? 'background: rgba(251,191,36,0.08); border: 1px solid rgba(251,191,36,0.3);'
      : 'background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.07);';

    multiDiv.innerHTML += `
      <div class="mp-row ${isTopPlayer ? 'winner' : ''}" style="flex-direction:column; align-items:flex-start; padding:14px; margin-bottom:10px; border-radius:12px; ${rowBg}">
        <div style="display:flex; justify-content:space-between; width:100%; padding-bottom:8px; margin-bottom:8px; border-bottom:1px solid rgba(255,255,255,0.06);">
          <b style="font-size:1rem;">${rankLabel} ${p.name}</b>
          <b style="color:#fbbf24; font-family:'Orbitron',monospace; font-size:1rem;">${Math.round(p.score || 0).toLocaleString()} puan</b>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; width:100%; font-size:0.78rem; color:#94a3b8;">
          <span>📈 Büyüme: %${(s.growth||0).toFixed(1)}</span>
          <span>🔥 Enflasyon: %${(s.inflation||0).toFixed(1)}</span>
          <span>😊 Destek: %${Math.round(s.approval||0)}</span>
          <span>🔄 Tur: ${s.turn||0}</span>
        </div>
      </div>
    `;
  }

  // 5. Butonu güncelle - getElementById ile doğru butonu bul
  const btn = document.getElementById('resultMainBtn');
  btn.textContent = '🔄 Ana Menüye Dön';
  btn.onclick = showSetup;
}
function resetGame() {
  usedEvents.clear();
  Object.values(charts).forEach(c => c.destroy());
  charts = {};
  initGame();
}

function getHint() {
  if (G.hintsLeft <= 0) return;

  if (!G.usedHintCategories) G.usedHintCategories = new Set();

  const categories = [
    {
      id: 'monetary',
      title: "🏦 Para Politikası (Enflasyon)",
      check: () => G.inflation > 15,
      getAdvice: () => {
        const targetInt = Math.min(80, Math.max(10, Math.round(G.inflation * 1.2)));
        const targetMoney = Math.max(5, Math.min(30, 40 - Math.round(G.inflation / 2)));
        return {
          do: `Faizi %${targetInt - 5}-%${targetInt + 5} arasına çekin, Para Arzını %${targetMoney} altına indirin.`,
          why: `Enflasyonunuz %${G.inflation.toFixed(1)}. Mevcut %${G.interest} faiz yetersiz kalıyor. Parayı sıkılaştırmak fiyat artış hızını matematiksel olarak kesecektir.`,
          res: "Enflasyon 2-3 tur içinde hızla düşer, ancak büyüme %1-2 gerileyebilir."
        };
      }
    },
    {
      id: 'fiscal',
      title: "🏗️ Maliye Politikası (Harcama)",
      check: () => G.unemployment > 8 || G.growth < 3,
      getAdvice: () => {
        const targetSpend = Math.min(70, Math.max(30, Math.round(G.unemployment * 3)));
        return {
          do: `Kamu Harcamalarını %${targetSpend - 5}-%${targetSpend + 5} aralığına yükseltin.`,
          why: `İşsizlik %${G.unemployment.toFixed(1)} seviyesinde. Devletin piyasaya doğrudan nakit girişi sağlaması istihdamı tetikleyecektir.`,
          res: "İşsizlik düşer ve büyüme canlanır, fakat bütçe açığı büyüme eğilimine girer."
        };
      }
    },
    {
      id: 'tax',
      title: "📋 Vergi ve Refah Dengesi",
      check: () => G.happiness < 60 || G.growth < 4,
      getAdvice: () => {
        const targetTax = Math.max(10, Math.min(35, 45 - Math.round(G.unemployment / 2)));
        return {
          do: `Vergi Oranını %${targetTax} seviyesinin altına düşürün.`,
          why: `Halkın üzerindeki %${G.tax} vergi yükü tüketimi ve yatırımı baltalıyor. Vergi indirimi 'Laffer Eğrisi' etkisiyle büyümeyi tetikleyecektir.`,
          res: "Halkın mutluluğu (Happiness) artar, piyasa canlanır. Bütçe kısa vadede azalır ama büyüme telafi eder."
        };
      }
    },
    {
      id: 'budget',
      title: "💰 Bütçe ve Borç Yönetimi",
      check: () => G.budget < -600,
      getAdvice: () => {
        return {
          do: `Harcalamaları %25 altına çekin ve Vergiyi %35 üzerine çıkarın.`,
          why: `Bütçe açığınız ${Math.round(G.budget)} B₺ ile sürdürülemez noktada. Borç krizini önlemek için kemer sıkma politikası (Austerity) şart.`,
          res: "Bütçe dengesi hızla düzelir, ancak halk desteği (Approval) geçici olarak düşebilir."
        };
      }
    },
    {
      id: 'liquidity',
      title: "💵 Likidite ve Yatırım",
      check: () => true, // Fallback / Investment focus
      getAdvice: () => {
        return {
          do: `Para Arzını %20-30, Faizi %25-35 arasında tutarak 'Optimal Denge' kurun.`,
          why: `Ekonomide istikrar için 'İmkansız Üçlü' dengesini korumalısınız. Mevcut şartlarda en verimli yatırım ortamı bu oranlardadır.`,
          res: "Dengeli büyüme ve düşük volatilite sağlar."
        };
      }
    }
  ];

  // Pick a category that hasn't been used yet AND its check passes
  let selected = categories.find(c => !G.usedHintCategories.has(c.id) && c.check());
  
  // If all critical ones used or none pass, pick an unused one
  if (!selected) {
    selected = categories.find(c => !G.usedHintCategories.has(c.id));
  }
  
  // Final fallback (shouldn't happen with 5/5)
  if (!selected) selected = categories[0];

  G.usedHintCategories.add(selected.id);
  const advice = selected.getAdvice();

  G.hintsLeft--;
  document.getElementById('hintsLeft').textContent = G.hintsLeft;
  if (G.hintsLeft === 0) document.getElementById('btnHint').disabled = true;

  document.getElementById('hintTitle').textContent = selected.title;
  document.getElementById('hintBody').innerHTML = `
    <div class="hint-item"><b>📍 Ne Yapılmalı?</b> ${advice.do}</div>
    <div class="hint-item"><b>❓ Neden?</b> ${advice.why}</div>
    <div class="hint-item"><b>⚠️ Sonuçlar:</b> ${advice.res}</div>
  `;
  document.getElementById('hintModal').classList.remove('hidden');
}

function closeHint() {
  document.getElementById('hintModal').classList.add('hidden');
}

// ===================== INIT =====================
fetchMarketData();
initGame();
setInterval(fetchMarketData, 5 * 60 * 1000);

// Auth: oturum kontrolü
checkAutoLogin();

