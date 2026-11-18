// Page content for the exposure calculator (text is visible without JS).
const SHUT = [1 / 8000, 1 / 4000, 1 / 2000, 1 / 1000, 1 / 500, 1 / 250, 1 / 125, 1 / 60, 1 / 30, 1 / 15, 1 / 8, 1 / 4, 1 / 2, 1, 2, 4, 8, 15, 30];
const fmt = t => (t >= 1 ? (Number.isInteger(t) ? t : t.toFixed(1)) + ' с' : '1/' + Math.round(1 / t) + ' с');
const nearest = t => SHUT.reduce((b, s) => Math.abs(Math.log2(s / t)) < Math.abs(Math.log2(b / t)) ? s : b, SHUT[0]);
const AP = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];

export const FAQ = [
  ['Что такое EV и ступень экспозиции?', 'Ступень (stop) — изменение количества света вдвое. Значение экспозиции EV связывает диафрагму и выдержку: EV = log2(N² / t), где N — диафрагмовое число, а t — выдержка в секундах. Увеличение EV на единицу означает на ступень меньше света.'],
  ['Почему при диафрагме f/4 выдержка вдвое короче, чем при f/5.6?', 'Диафрагма f/4 пропускает вдвое больше света, чем f/5.6, поэтому для той же яркости кадра выдержку сокращают вдвое. Соседние значения полного ряда диафрагм отличаются на одну ступень.'],
  ['Как ISO связано с выдержкой?', 'Удвоение ISO даёт на ступень более яркий снимок при тех же диафрагме и выдержке, поэтому выдержку можно сократить вдвое. Платой за высокое ISO обычно становится шум.'],
  ['Что выбрать: ISO, диафрагму или выдержку?', 'Это зависит от задачи. Диафрагма влияет на глубину резкости, выдержка на передачу движения и резкость при съёмке с рук, ISO на шум. Сначала решите, что важнее для сюжета, и подстройте остальные параметры.'],
  ['Подходит ли калькулятор для вспышки и студии?', 'Нет, расчёт относится к постоянному свету. При съёмке импульсным светом яркость определяется мощностью вспышки и диафрагмой, а выдержка влияет только на фоновый свет.'],
  ['Почему результат отличается от показаний камеры?', 'Камера считает экспозицию по своему замеру и режиму. Калькулятор лишь пересчитывает эквивалентные сочетания от выбранной вами отправной точки, поэтому пользуйтесь им вместе с гистограммой кадра.']
];

export function toolPageMain({ TOOL_URL }) {
  const base = { n: 8, t: 1 / 125, iso: 100 };
  const ev100 = Math.log2(base.n * base.n / base.t) - Math.log2(base.iso / 100);
  const rows = AP.map(n => {
    const t = base.t * (n / base.n) ** 2;
    return `<tr${n === base.n ? ' style="font-weight:bold"' : ''}><td>f/${n}</td><td>${fmt(t)}</td><td>${fmt(nearest(t))}</td></tr>`;
  }).join('');
  const rowsIso = [100, 200, 400, 800, 1600].map(iso => {
    const t = base.t * (100 / iso);
    return `<tr><td>${iso}</td><td>${fmt(nearest(t))}</td></tr>`;
  }).join('');
  const faqHtml = FAQ.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('');

  const main = `<h1>Калькулятор экспозиции: эквивалентные выдержка, диафрагма и ISO</h1>
<p class="date">Обновлено ноябрь 2026</p>
<p class="lead">Введите настройки удачного кадра, и калькулятор покажет, какие выдержки подойдут при других диафрагмах и значении ISO, чтобы яркость снимка осталась прежней. Расчёт выполняется прямо в браузере.</p>
<div class="tool">
<div class="tool-box" id="calc">
<div class="tool-grid">
<label>Диафрагма<select id="ap"></select></label>
<label>Выдержка<select id="sh"></select></label>
<label>ISO<select id="is"></select></label>
<label>Новое ISO<select id="is2"></select></label>
</div>
<div class="tool-res" id="res" aria-live="polite">Выберите значения, чтобы увидеть результат.</div>
<div id="out"></div>
<noscript><p>Для интерактивного расчёта нужен JavaScript. Готовый пример и формулы приведены ниже.</p></noscript>
</div>

<h2>Как это работает</h2>
<p>Яркость кадра определяют три величины: диафрагма, выдержка и чувствительность ISO. Если одну величину изменить на ступень, остальные можно сдвинуть так, чтобы общий результат остался тем же. Калькулятор использует формулу:</p>
<p><strong>t₂ = t₁ × (N₂ / N₁)² × (ISO₁ / ISO₂)</strong>, где t — выдержка, N — диафрагмовое число, а ISO — чувствительность. Показатель экспозиции вычисляется как EV = log₂(N² / t), для ISO 100.</p>
<ol><li>Выберите диафрагму, выдержку и ISO, которые дали правильную экспозицию.</li><li>При необходимости выберите новое значение ISO.</li><li>В таблице посмотрите выдержки для каждой диафрагмы и выберите ту, что подходит вашему сюжету.</li></ol>

<h2>Пример расчёта</h2>
<p>Пейзаж снят с параметрами f/8, 1/125 с и ISO 100, это примерно EV ${ev100.toFixed(0)}. Нужно открыть диафрагму для портрета с размытым фоном. Эквивалентные выдержки при ISO 100:</p>
<table><thead><tr><th>Диафрагма</th><th>Расчётная выдержка</th><th>Ближайшая стандартная</th></tr></thead><tbody>${rows}</tbody></table>
<p>Если для сохранения резкости нужна выдержка 1/250 с при f/8, поднимите ISO. Для той же экспозиции подойдут такие пары (f/8):</p>
<table><thead><tr><th>ISO</th><th>Выдержка при f/8</th></tr></thead><tbody>${rowsIso}</tbody></table>

<h2>Что меняет каждый параметр</h2>
<table><thead><tr><th>Параметр</th><th>Влияет на</th><th>Когда менять</th></tr></thead><tbody>
<tr><td>Диафрагма</td><td>Глубину резкости и количество света</td><td>Портрет с размытым фоном: f/1.8–f/4; пейзаж и архитектура: f/8–f/11</td></tr>
<tr><td>Выдержка</td><td>Передачу движения и резкость при съёмке с рук</td><td>Спорт и дети: 1/500 с и короче; шёлковая вода: от 1/4 с и длиннее</td></tr>
<tr><td>ISO</td><td>Яркость и уровень шума</td><td>Держите минимальным; поднимайте, когда иначе не получить нужную выдержку</td></tr>
</tbody></table>

<h2>Ориентиры: правило «солнечные 16»</h2>
<p>В ясный солнечный день при диафрагме f/16 выдержку выбирают близкой к 1/ISO секунды, например 1/100 с при ISO 100. Дальше можно пересчитывать пары калькулятором.</p>
<table><thead><tr><th>Освещение</th><th>Диафрагма при выдержке 1/ISO</th></tr></thead><tbody>
<tr><td>Яркое солнце, резкие тени</td><td>f/16</td></tr>
<tr><td>Лёгкая дымка, мягкие тени</td><td>f/11</td></tr>
<tr><td>Тонкая облачность, едва заметные тени</td><td>f/8</td></tr>
<tr><td>Сплошная облачность, теней нет</td><td>f/5.6</td></tr>
<tr><td>Сильная облачность или открытая тень</td><td>f/4</td></tr>
</tbody></table>
<p>Подробнее о параметрах читайте в материалах <a href="/archives/3787">«Глубина резкости фото»</a>, <a href="/archives/2070">«Короткая и длинная выдержка в фотографии»</a> и <a href="/archives/1385">«20 вопросов и ответов для начинающих фотографов»</a>. Другие статьи собраны в <a href="/materials">каталоге материалов</a>.</p>

<section class="faq"><h2>Вопросы и ответы</h2>${faqHtml}</section>
</div>
<script>
(function(){
var AP=${JSON.stringify(AP)};
var SH=${JSON.stringify(SHUT)};
var IS=[50,100,200,400,800,1600,3200,6400,12800];
function f(t){return t>=1?(Number.isInteger(t)?t:t.toFixed(1))+' с':'1/'+Math.round(1/t)+' с'}
function near(t){var b=SH[0];SH.forEach(function(s){if(Math.abs(Math.log2(s/t))<Math.abs(Math.log2(b/t)))b=s});return b}
function fill(id,arr,fmt,sel){var e=document.getElementById(id);arr.forEach(function(v,i){var o=document.createElement('option');o.value=i;o.textContent=fmt(v);if(v===sel)o.selected=true;e.appendChild(o)})}
fill('ap',AP,function(v){return 'f/'+v},8);
fill('sh',SH,f,1/125);
fill('is',IS,function(v){return 'ISO '+v},100);
fill('is2',IS,function(v){return 'ISO '+v},100);
function calc(){
var n=AP[+ap.value],t=SH[+sh.value],i1=IS[+is.value],i2=IS[+is2.value];
var ev=Math.log2(n*n/t)-Math.log2(i1/100);
document.getElementById('res').innerHTML='Экспозиция: <strong>EV '+ev.toFixed(1)+'</strong> (при ISO 100). Новое ISO '+i2+': выдержка пересчитывается автоматически.';
var h='<table><thead><tr><th>Диафрагма</th><th>Расчётная выдержка</th><th>Ближайшая стандартная</th></tr></thead><tbody>';
AP.forEach(function(a){var x=t*Math.pow(a/n,2)*(i1/i2);h+='<tr'+(a===n?' style="font-weight:bold"':'')+'><td>f/'+a+'</td><td>'+f(x)+'</td><td>'+f(near(x))+'</td></tr>'});
document.getElementById('out').innerHTML=h+'</tbody></table>';
}
['ap','sh','is','is2'].forEach(function(id){document.getElementById(id).addEventListener('change',calc)});
calc();
})();
</script>`;
  return {
    title: 'Калькулятор экспозиции: выдержка, диафрагма и ISO',
    desc: 'Онлайн-калькулятор экспозиции: введите диафрагму, выдержку и ISO, и узнайте эквивалентные пары настроек с тем же EV. Формулы, пример и ответы на вопросы.',
    main, faq: FAQ
  };
}
