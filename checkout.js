/* Pure fixed-point quote engine + browser-only demo checkout. No transfers, wallets or remote requests. */
(function (root) {
  'use strict';
  const CURRENCIES = Object.freeze({USDC:{decimals:6},USDT:{decimals:6},SOL:{decimals:9}});
  const DEFAULTS = Object.freeze({tokenPriceUSD:'0.005',solPriceUSD:'150',minimumUSD:'25',maximumUSD:'10000',tokenDecimals:6});
  const BONUS_TIERS = Object.freeze([
    Object.freeze({sol:'5',bonus:50}),
    Object.freeze({sol:'3',bonus:15}),
    Object.freeze({sol:'1',bonus:5})
  ]);
  const DEMO_REFERENCE = 'DEMO-NOT-A-PAYMENT-ADDRESS';
  function parseDecimal(value, decimals) {
    const s = String(value).trim();
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18 || s.length > 40 || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return null;
    const [whole='0', frac=''] = s.split('.');
    if (frac.length > decimals) return null;
    return BigInt(whole || '0') * 10n ** BigInt(decimals) + BigInt((frac+'0'.repeat(decimals)).slice(0,decimals) || '0');
  }
  function decimalString(units, decimals) {
    const negative = units < 0n;
    const s=(negative ? -units : units).toString().padStart(decimals+1,'0');
    if (!decimals) return (negative?'-':'')+s;
    const fraction=s.slice(-decimals).replace(/0+$/,'');
    return (negative?'-':'')+s.slice(0,-decimals)+(fraction?'.'+fraction:'');
  }
  function bonusPercentForSol(amount) {
    const units = parseDecimal(amount, 9);
    if (units === null) return 0;
    for (const tier of BONUS_TIERS) {
      const threshold = parseDecimal(tier.sol, 9);
      if (threshold !== null && units >= threshold) return tier.bonus;
    }
    return 0;
  }
  function applyBonus(tokenUnits, percent, tokenDecimals) {
    if (!percent) return {tokenUnits, tokens: decimalString(tokenUnits, tokenDecimals), bonusPercent: 0};
    const boosted = tokenUnits + (tokenUnits * BigInt(percent)) / 100n;
    return {tokenUnits: boosted, tokens: decimalString(boosted, tokenDecimals), bonusPercent: percent};
  }
  function quote(amount, currency, configuration) {
    const config = Object.assign({},DEFAULTS,configuration||{});
    if (!Object.prototype.hasOwnProperty.call(CURRENCIES,currency)) return {ok:false,error:'Choose a supported payment token.'};
    const precision=CURRENCIES[currency].decimals;
    const amountUnits=parseDecimal(amount,precision);
    if(amountUnits===null) return {ok:false,error:'Enter a positive amount with up to '+precision+' decimal places.'};
    if(amountUnits===0n) return {ok:false,error:'Enter an amount to calculate your $PRIME.'};
    const price=parseDecimal(config.tokenPriceUSD,6),rate=parseDecimal(currency==='SOL'?config.solPriceUSD:'1',6),min=parseDecimal(config.minimumUSD,6),max=parseDecimal(config.maximumUSD,6);
    if(price===null||price<=0n||rate===null||rate<=0n||min===null||max===null||max<min||!Number.isInteger(config.tokenDecimals)||config.tokenDecimals<0||config.tokenDecimals>12) return {ok:false,error:'The preview rates are not configured correctly.'};
    const scale=10n**BigInt(precision), usdNumerator=amountUnits*rate;
    if(usdNumerator<min*scale) return {ok:false,error:'The example minimum is $'+decimalString(min,6)+'.'};
    if(usdNumerator>max*scale) return {ok:false,error:'The example maximum is $'+Number(decimalString(max,6)).toLocaleString('en-US')+'.'};
    const usdUnits=usdNumerator/scale;
    const baseTokenUnits=(usdNumerator*10n**BigInt(config.tokenDecimals))/(scale*price);
    const bonusPercent = currency === 'SOL' ? bonusPercentForSol(decimalString(amountUnits, precision)) : 0;
    const boosted = applyBonus(baseTokenUnits, bonusPercent, config.tokenDecimals);
    return {
      ok:true,
      currency,
      amount:decimalString(amountUnits,precision),
      usd:decimalString(usdUnits,6),
      tokens:boosted.tokens,
      tokenUnits:boosted.tokenUnits.toString(),
      baseTokens:decimalString(baseTokenUnits,config.tokenDecimals),
      bonusPercent:boosted.bonusPercent
    };
  }
  function fromUSD(value,currency,configuration) {
    if(!Object.prototype.hasOwnProperty.call(CURRENCIES,currency)) return '';
    const usd=parseDecimal(value,6);
    const rate=parseDecimal(currency==='SOL'?((configuration||{}).solPriceUSD||DEFAULTS.solPriceUSD):'1',6);
    if(usd===null||rate===null||rate<=0n) return '';
    const scale=10n**BigInt(CURRENCIES[currency].decimals);
    let units=usd*scale/rate;
    const minimum=parseDecimal((configuration||{}).minimumUSD||DEFAULTS.minimumUSD,6);
    if(usd===minimum && units*rate<usd*scale) units+=1n;
    return decimalString(units,CURRENCIES[currency].decimals);
  }
  function initialSelection(search, configuration) {
    const config=Object.assign({},DEFAULTS,configuration||{});
    const preferred=quote('3','SOL',config).ok?'3':fromUSD(String(config.minimumUSD),'SOL',config);
    const fallback={currency:'SOL',amount:preferred,notice:''};
    const raw=String(search||'');
    if(!raw || raw==='?') return fallback;
    if(raw.length>2048) return {...fallback,notice:'The linked amount could not be loaded. Choose a SOL pack below.'};
    const params=new URLSearchParams(raw);
    const selected=(params.get('asset')||'SOL').toUpperCase();
    if(params.getAll('asset').length>1 || params.getAll('amount').length>1 || selected !== 'SOL') return {...fallback,notice:'This preview is Solana-only. Choose a SOL pack below.'};
    const value=params.has('amount')?params.get('amount'):preferred;
    const result=quote(value,'SOL',config);
    if(!result.ok) return {...fallback,notice:'The linked amount is outside the example limits or is invalid. Choose a SOL pack below.'};
    return {currency:'SOL',amount:result.amount,notice:''};
  }
  const api=Object.freeze({parseDecimal,decimalString,quote,fromUSD,initialSelection,bonusPercentForSol,BONUS_TIERS,CURRENCIES,DEMO_REFERENCE});
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  if(root) root.PRIME_CHECKOUT=api;
  if(typeof document==='undefined') return;
  const form=document.getElementById('buy-form');
  if(!form) return;
  const config=Object.assign({},DEFAULTS,root.PRIME_CONFIG||{});
  const amount=document.getElementById('pay-amount'),symbol=document.getElementById('pay-symbol'),error=document.getElementById('amount-error'),receive=document.getElementById('receive-amount'),usd=document.getElementById('usd-value'),reviewButton=document.getElementById('review-button'),review=document.getElementById('purchase-review');
  const bonusLive=document.getElementById('bonus-live');
  const initial=initialSelection(root.location.search,config);
  let selected='SOL',currentQuote=null;
  amount.value=initial.amount;
  const linkNotice=document.getElementById('link-notice');
  if(initial.notice){linkNotice.textContent=initial.notice;linkNotice.hidden=false;}
  const numberFormat=new Intl.NumberFormat('en-US',{maximumFractionDigits:6});
  const moneyFormat=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2});
  document.getElementById('token-price').textContent='$'+config.tokenPriceUSD;
  document.getElementById('amount-bounds').textContent='SOL on Solana';
  document.querySelectorAll('[data-checkout-network]').forEach(el=>{el.textContent=config.network||'Solana';});
  function syncBonusButtons(){
    const amountUnits=parseDecimal(amount.value,9);
    document.querySelectorAll('.buy-bonus').forEach(button=>{
      const exact=amountUnits!==null && amountUnits===parseDecimal(button.dataset.sol,9);
      button.classList.toggle('is-active',exact);
      button.setAttribute('aria-pressed',String(exact));
    });
    if(bonusLive){
      const pct=currentQuote&&currentQuote.ok?currentQuote.bonusPercent:0;
      bonusLive.querySelector('strong').textContent=pct?'+'+pct+'%':'None';
      bonusLive.classList.toggle('is-empty',!pct);
    }
  }
  function render(showError=true){
    currentQuote=quote(amount.value,selected,config);
    symbol.textContent='SOL';
    error.textContent=(!currentQuote.ok&&showError)?currentQuote.error:'';
    amount.setAttribute('aria-invalid',String(!currentQuote.ok));
    amount.parentElement.classList.toggle('has-error',!currentQuote.ok&&showError);
    receive.textContent=currentQuote.ok?numberFormat.format(Number(currentQuote.tokens)):'—';
    usd.textContent=currentQuote.ok?moneyFormat.format(Number(currentQuote.usd)):'—';
    reviewButton.disabled=!currentQuote.ok;
    document.getElementById('rate-note').textContent='Illustrative rate: 1 SOL = $'+numberFormat.format(Number(config.solPriceUSD))+'. Bonus applied on qualifying packs. Payments disabled.';
    syncBonusButtons();
  }
  document.querySelectorAll('.buy-bonus').forEach(button=>button.addEventListener('click',()=>{
    amount.value=button.dataset.sol;
    document.querySelectorAll('.buy-bonus').forEach(b=>{
      const on=b===button;
      b.classList.toggle('is-active',on);
      b.setAttribute('aria-pressed',String(on));
    });
    render();
  }));
  amount.addEventListener('input',()=>render(true));
  form.addEventListener('submit',event=>{
    event.preventDefault();render();
    if(!currentQuote.ok){amount.focus();return;}
    document.getElementById('review-pay').textContent=new Intl.NumberFormat('en-US',{maximumFractionDigits:9}).format(Number(currentQuote.amount))+' SOL';
    const bonusEl=document.getElementById('review-bonus');
    if(bonusEl) bonusEl.textContent=currentQuote.bonusPercent?'+'+currentQuote.bonusPercent+'% $PRIME bonus':'No bonus';
    document.getElementById('review-receive').textContent=numberFormat.format(Number(currentQuote.tokens))+' $PRIME';
    form.hidden=true;review.hidden=false;
    document.getElementById('step-one').classList.remove('is-current');document.getElementById('step-two').classList.add('is-current');
    document.getElementById('review-title').focus({preventScroll:true});
    document.getElementById('calculator').scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  });
  document.getElementById('edit-purchase').addEventListener('click',()=>{
    review.hidden=true;form.hidden=false;
    document.getElementById('step-one').classList.add('is-current');document.getElementById('step-two').classList.remove('is-current');
    amount.focus({preventScroll:true});
  });
  render(false);
})(typeof window!=='undefined'?window:null);
