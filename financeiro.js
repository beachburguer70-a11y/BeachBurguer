const $=id=>document.getElementById(id), TK='bb_store_token'; let token=localStorage.getItem(TK)||'', ledgerEditingId=null, ledgerCache=[]; const moeda=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}); const hoje=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date());
$('data').value=hoje(); $('senha').value=token;
async function api(body){const r=await fetch('/api/finance',{method:'POST',headers:{'Content-Type':'application/json','X-Store-Token':token},body:JSON.stringify(body)});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Erro');return d}
async function entrar(){token=$('senha').value.trim();try{await api({action:'summary',date:$('data').value});localStorage.setItem(TK,token);$('login').classList.add('hidden');$('app').classList.remove('hidden');carregar()}catch(e){alert('Senha inválida ou banco ainda não preparado.')}}
$('entrar').onclick=entrar;$('senha').onkeydown=e=>{if(e.key==='Enter')entrar()};$('sair').onclick=()=>{localStorage.removeItem(TK);location.reload()};$('atualizar').onclick=carregar;
const num=id=>Math.max(0,Number($(id)?.value||0)||0);
function calcular(){const baseCash=Number($('dinheiro').dataset.base||0),baseCard=Number($('cartao').dataset.base||0),basePix=Number($('pix').dataset.base||0);const ac=num('apagarCartao'),ad=num('apagarDinheiro'),tc=num('taxaCartao'),tp=num('taxaPix');const cash=baseCash+ad,card=baseCard+ac,pix=basePix,total=cash+card+pix;$('dinheiro').textContent=moeda(cash);$('cartao').textContent=moeda(card);$('pix').textContent=moeda(pix);$('total').textContent=moeda(total);$('cartaoLiquido').textContent=moeda(Math.max(0,card-tc));$('pixLiquido').textContent=moeda(Math.max(0,pix-tp));$('totalTaxas').textContent=moeda(tc+tp);$('totalLiquido').textContent=moeda(Math.max(0,total-tc-tp));}
['apagarDinheiro','apagarCartao','taxaCartao','taxaPix'].forEach(id=>$(id).addEventListener('input',calcular));
async function carregar(){try{const d=await api({action:'summary',date:$('data').value});const t=d.sales.totals,c=d.closing||{};$('dinheiro').dataset.base=t.Dinheiro;$('cartao').dataset.base=t['Cartão'];$('pix').dataset.base=t.Pix;$('apagarDinheiro').value=c.apagar_cash||'';$('apagarCartao').value=c.apagar_card||'';$('taxaCartao').value=c.card_fee||'';$('taxaPix').value=c.pix_fee||'';calcular();renderContas(d.accounts);renderLivro(d.ledger)}catch(e){alert(e.message)}}
$('salvarFechamento').onclick=async()=>{try{await api({action:'save_closing',date:$('data').value,apagar_cash:num('apagarDinheiro'),apagar_card:num('apagarCartao'),card_fee:num('taxaCartao'),pix_fee:num('taxaPix')});alert('Fechamento salvo e recebimentos de “A pagar” lançados no Livro Caixa.');carregar()}catch(e){alert(e.message)}};
$('criarConta').onclick=async()=>{try{const d=await api({action:'create_account',description:$('contaDesc').value,amount_due:$('contaValor').value});$('contaDesc').value='';$('contaValor').value='';alert(d.merged?`Valor de ${moeda(d.added)} somado à conta existente.`:'Conta criada.');carregar()}catch(e){alert(e.message)}};
$('addLanc').onclick=async()=>{try{const payload={type:$('lancTipo').value,description:$('lancDesc').value,amount:$('lancValor').value};if(ledgerEditingId)await api({action:'edit_ledger',id:ledgerEditingId,...payload});else await api({action:'add_ledger',date:$('data').value,...payload});cancelarEdicaoLancamento();carregar()}catch(e){alert(e.message)}};
$('cancelEditLanc')?.addEventListener('click',cancelarEdicaoLancamento);
function renderContas(list){const ativas=(list||[]).filter(a=>a.status!=='quitada' && Number(a.remaining||0)>0);$('contas').innerHTML=ativas.map(a=>`<div class="account"><div style="display:flex;justify-content:space-between;gap:8px"><strong>${esc(a.description)}</strong><span class="pill">${esc(a.status)}</span></div><div class="muted">Valor a pagar: ${moeda(a.amount_due)} • Pago: ${moeda(a.amount_paid)} • <strong>Restante: ${moeda(a.remaining)}</strong></div>${a.status!=='quitada'?`<div style="display:flex;gap:7px;margin-top:8px"><input id="pay${a.id}" type="number" step="0.01" placeholder="Valor pago"><button class="btn green" onclick="pagar(${a.id})">Registrar pagamento</button></div>`:''}</div>`).join('')||'<p class="muted">Nenhuma conta cadastrada.</p>'}
let pagamentoPendente=null;
function fecharModalCompoeCaixa(){ $('modalCompoeCaixa').classList.add('hidden'); pagamentoPendente=null; }
async function confirmarPagamentoConta(compoeCaixa){
  const p=pagamentoPendente;
  if(!p)return;
  $('modalCompoeCaixa').classList.add('hidden');
  try{
    await api({action:'pay_account',id:p.id,amount_paid:p.amount,date:$('data').value,compose_cash:!!compoeCaixa});
    pagamentoPendente=null;
    await carregar();
    if(!$('painelMensal').classList.contains('hidden')) await carregarResumoMensalV3153();
  }catch(e){pagamentoPendente=null;alert(e.message)}
}
window.pagar=id=>{
  const el=$('pay'+id);
  const amount=Number(el?.value||0);
  if(!amount||amount<=0){alert('Informe o valor pago.');el?.focus();return;}
  pagamentoPendente={id,amount};
  $('modalCompoeCaixa').classList.remove('hidden');
};
$('compoeCaixaSim').onclick=()=>confirmarPagamentoConta(true);
$('compoeCaixaNao').onclick=()=>confirmarPagamentoConta(false);
function renderLivro(list){ledgerCache=list||[];$('livro').innerHTML=ledgerCache.map(x=>`<div class="ledger-line"><span>${esc(x.description)}<br><small class="muted">${esc(x.source||'')}</small></span><span class="ledger-actions"><strong class="${x.type}">${x.type==='saida'?'-':'+'} ${moeda(x.amount)}</strong><button class="btn dark edit-ledger-btn" type="button" onclick="editarLancamento(${Number(x.id)})">✏️ Editar</button><button class="btn delete-ledger-btn" type="button" onclick="apagarLancamento(${Number(x.id)})">🗑️ Apagar</button></span></div>`).join('')||'<p class="muted">Sem lançamentos nesta data.</p>'}
window.editarLancamento=id=>{const x=ledgerCache.find(v=>Number(v.id)===Number(id));if(!x)return;ledgerEditingId=Number(id);$('lancDesc').value=x.description||'';$('lancTipo').value=x.type||'saida';$('lancValor').value=Number(x.amount||0);$('addLanc').textContent='Salvar alteração';$('addLanc').classList.remove('yellow');$('addLanc').classList.add('green');$('cancelEditLanc')?.classList.remove('hidden');$('lancDesc').focus()};
window.apagarLancamento=async id=>{const x=ledgerCache.find(v=>Number(v.id)===Number(id));if(!x)return;const auto=String(x.source||'')&&String(x.source||'')!=='manual';const aviso=auto?'\n\nEste lançamento foi criado automaticamente. Apagar aqui remove somente o lançamento do Livro Caixa e não desfaz a operação que o originou.':'';if(!confirm(`Apagar o lançamento “${x.description||'Lançamento'}” de ${moeda(x.amount)}?${aviso}`))return;try{await api({action:'delete_ledger',id:Number(id)});if(Number(ledgerEditingId)===Number(id))cancelarEdicaoLancamento();await carregar();}catch(e){alert(e.message)}};
function cancelarEdicaoLancamento(){ledgerEditingId=null;$('lancDesc').value='';$('lancValor').value='';$('lancTipo').value='saida';$('addLanc').textContent='Lançar';$('addLanc').classList.remove('green');$('addLanc').classList.add('yellow');$('cancelEditLanc')?.classList.add('hidden')}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
if(token)entrar();
// V31.53 — Resumo mensal do Livro Caixa
const mesAtual=()=>hoje().slice(0,7);
if($('mesResumo'))$('mesResumo').value=mesAtual();
let periodoResumoAtivoV3170=false;
function alternarFinanceiroV3153(modo){
  const mensal=modo==='mensal';
  $('painelDiario')?.classList.toggle('hidden',mensal);
  $('painelMensal')?.classList.toggle('hidden',!mensal);
  $('verDiario')?.classList.toggle('ativo',!mensal);
  $('verMensal')?.classList.toggle('ativo',mensal);
  $('verDiario')?.classList.toggle('yellow',!mensal);
  $('verDiario')?.classList.toggle('dark',mensal);
  $('verMensal')?.classList.toggle('yellow',mensal);
  $('verMensal')?.classList.toggle('dark',!mensal);
  if(mensal)carregarResumoMensalV3153();
}
$('verDiario')?.addEventListener('click',()=>alternarFinanceiroV3153('diario'));
$('verMensal')?.addEventListener('click',()=>alternarFinanceiroV3153('mensal'));
$('atualizarResumo')?.addEventListener('click',carregarResumoMensalV3153);
$('mesResumo')?.addEventListener('change',()=>{periodoResumoAtivoV3170=false;$('periodoInicio').value='';$('periodoFim').value='';carregarResumoMensalV3153()});
$('aplicarPeriodo')?.addEventListener('click',()=>{
  const inicio=$('periodoInicio').value,fim=$('periodoFim').value;
  if(!inicio||!fim){alert('Escolha a data inicial e a data final do período.');return}
  if(inicio>fim){alert('A data inicial não pode ser posterior à data final.');return}
  periodoResumoAtivoV3170=true;
  carregarResumoMensalV3153();
});
$('limparPeriodo')?.addEventListener('click',()=>{
  periodoResumoAtivoV3170=false;
  $('periodoInicio').value='';
  $('periodoFim').value='';
  carregarResumoMensalV3153();
});
function nomeDiaV3153(date){
  const [y,m,d]=String(date).split('-').map(Number);
  const dt=new Date(y,m-1,d,12,0,0);
  const dia=new Intl.DateTimeFormat('pt-BR',{weekday:'long'}).format(dt);
  const dm=new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short'}).format(dt).replace('.','');
  return `${dm} — ${dia.charAt(0).toUpperCase()+dia.slice(1)}`;
}
function somarLancamentosDiasV3170(days,limiteInicio,limiteFim){
  let receitas=0,despesas=0;
  const filtrados=(days||[]).filter(day=>day.date>=limiteInicio&&day.date<=limiteFim);
  for(const day of filtrados){receitas+=Number(day.receitas||0);despesas+=Number(day.despesas||0)}
  return {receitas,despesas,days:filtrados};
}
function avancarMesV3170(mes){
  const [y,m]=mes.split('-').map(Number);
  const dt=new Date(y,m,1);
  return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}`;
}
async function carregarResumoPeriodoV3170(inicio,fim){
  const primeiroMes=inicio.slice(0,7),ultimoMes=fim.slice(0,7);
  const meses=[];
  for(let m=primeiroMes;;m=avancarMesV3170(m)){meses.push(m);if(m===ultimoMes)break}
  const respostas=[];
  for(const month of meses)respostas.push(await api({action:'monthly_summary',month}));
  const todosDias=respostas.flatMap(d=>d.days||[]).sort((a,b)=>a.date.localeCompare(b.date));
  const filtrado=somarLancamentosDiasV3170(todosDias,inicio,fim);
  const diasAnteriores=somarLancamentosDiasV3170(todosDias,`${primeiroMes}-01`,inicio>`${primeiroMes}-01`?diaAnteriorV3170(inicio):`${primeiroMes}-01`);
  const saldoAnterior=Number(respostas[0]?.saldo_anterior||0)+diasAnteriores.receitas-diasAnteriores.despesas;
  const saldoAtual=saldoAnterior+filtrado.receitas-filtrado.despesas;
  return {receitas:filtrado.receitas,despesas:filtrado.despesas,saldo_anterior:saldoAnterior,saldo_atual:saldoAtual,days:filtrado.days};
}
function diaAnteriorV3170(date){
  const [y,m,d]=date.split('-').map(Number);
  const dt=new Date(y,m-1,d,12);
  dt.setDate(dt.getDate()-1);
  return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
}
function exibirResumoMensalV3153(d){
  $('receitasMes').textContent=moeda(d.receitas);
  $('despesasMes').textContent=moeda(d.despesas);
  $('saldoAnteriorMes').textContent=moeda(d.saldo_anterior);
  $('saldoAtualMes').textContent=moeda(d.saldo_atual);
  const days=[...(d.days||[])].sort((a,b)=>b.date.localeCompare(a.date));
  $('diasResumo').innerHTML=days.length?days.map(day=>`<section class="day-group"><div class="day-title"><strong>${esc(nomeDiaV3153(day.date))}</strong><span class="day-values">Receitas: <b class="entrada">${moeda(day.receitas)}</b> &nbsp; Despesas: <b class="saida">${moeda(day.despesas)}</b></span></div>${(day.entries||[]).map(x=>`<div class="day-entry"><span>${esc(x.description)}${x.source?`<small>${esc(x.source)}</small>`:''}</span><strong class="${x.type}">${x.type==='saida'?'-':'+'} ${moeda(x.amount)}</strong></div>`).join('')}</section>`).join(''):'<p class="muted">Nenhum lançamento neste período.</p>';
}
async function carregarResumoMensalV3153(){
  if(!$('mesResumo')||!token)return;
  try{
    let d;
    if(periodoResumoAtivoV3170){
      const inicio=$('periodoInicio').value,fim=$('periodoFim').value;
      if(!inicio||!fim||inicio>fim){periodoResumoAtivoV3170=false;return carregarResumoMensalV3153()}
      d=await carregarResumoPeriodoV3170(inicio,fim);
      $('filtroResumoInfo').textContent=`Exibindo de ${new Date(`${inicio}T12:00:00`).toLocaleDateString('pt-BR')} até ${new Date(`${fim}T12:00:00`).toLocaleDateString('pt-BR')}.`;
    }else{
      d=await api({action:'monthly_summary',month:$('mesResumo').value});
      $('filtroResumoInfo').textContent=`Exibindo o mês ${$('mesResumo').value.split('-').reverse().join('/')}. Para consultar um intervalo, escolha as duas datas e clique em Aplicar período.`;
    }
    exibirResumoMensalV3153(d);
  }catch(e){alert(e.message)}
}
