/* Pure fixed-point quote engine + browser-only demo checkout. No transfers, wallets or remote requests. */
(function (root) {
  'use strict';
  const CURRENCIES = Object.freeze({USDC:{decimals:6},USDT:{decimals:6},SOL:{decimals:9}});
  const DEFAULTS = Object.freeze({tokenPriceUSD:'0.005',solPriceUSD:'150',minimumUSD:'25',maximumUSD:'10000',tokenDecimals:6});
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
    const tokenUnits=(usdNumerator*10n**BigInt(config.tokenDecimals))/(scale*price);
    return {ok:true,currency,amount:decimalString(amountUnits,precision),usd:decimalString(usdUnits,6),tokens:decimalString(tokenUnits,config.tokenDecimals),tokenUnits:tokenUnits.toString()};
  }
  function fromUSD(value,currency,configuration) {
    if(!Object.prototype.hasOwnProperty.call(CURRENCIES,currency)) return '';
    const usd=parseDecimal(value,6);
    const rate=parseDecimal(currency==='SOL'?((configuration||{}).solPriceUSD||DEFAULTS.solPriceUSD):'1',6);
    if(usd===null||rate===null||rate<=0n) return '';
    const scale=10n**BigInt(CURRENCIES[currency].decimals);
    let units=usd*scale/rate;
    const minimum=parseDecimal((configuration||{}).minimumUSD||DEFAULTS.minimumUSD,6);
    // The exact minimum must remain valid when switching to a token with indivisible units.
    if(usd===minimum && units*rate<usd*scale) units+=1n;
    return decimalString(units,CURRENCIES[currency].decimals);
  }
  function initialSelection(search, configuration) {
    const config=Object.assign({},DEFAULTS,configuration||{});
    const preferred=quote('100','USDC',config).ok?'100':String(config.minimumUSD);
    const fallback={currency:'USDC',amount:preferred,notice:''};
    const raw=String(search||'');
    if(!raw || raw==='?') return fallback;
    if(raw.length>2048) return {...fallback,notice:'The linked amount could not be loaded. Choose an amount below.'};
    const params=new URLSearchParams(raw);
    const selected=(params.get('asset')||'USDC').toUpperCase();
    if(params.getAll('asset').length>1 || params.getAll('amount').length>1 || !Object.prototype.hasOwnProperty.call(CURRENCIES,selected)) return {...fallback,notice:'The linked payment option could not be loaded. Choose an amount below.'};
    const value=params.has('amount')?params.get('amount'):fromUSD(preferred,selected,config);
    const result=quote(value,selected,config);
    if(!result.ok) return {...fallback,notice:'The linked amount is outside the example limits or is invalid. Choose an amount below.'};
    return {currency:selected,amount:result.amount,notice:''};
  }
  const api=Object.freeze({parseDecimal,decimalString,quote,fromUSD,initialSelection,CURRENCIES,DEMO_REFERENCE});
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  if(root) root.PRIME_CHECKOUT=api;
  if(typeof document==='undefined') return;
  const form=document.getElementById('buy-form');
  if(!form) return;
  const config=Object.assign({},DEFAULTS,root.PRIME_CONFIG||{});
  const amount=document.getElementById('pay-amount'),symbol=document.getElementById('pay-symbol'),error=document.getElementById('amount-error'),receive=document.getElementById('receive-amount'),usd=document.getElementById('usd-value'),reviewButton=document.getElementById('review-button'),review=document.getElementById('purchase-review'),copy=document.getElementById('copy-reference'),copyMessage=document.getElementById('copy-message');
  const initial=initialSelection(root.location.search,config);
  let selected=initial.currency,currentQuote=null,copyTimer;
  amount.value=initial.amount;
  document.querySelectorAll('[data-currency]').forEach(button=>{button.classList.toggle('is-active',button.dataset.currency===selected);button.setAttribute('aria-pressed',String(button.dataset.currency===selected));});
  const linkNotice=document.getElementById('link-notice');
  if(initial.notice){linkNotice.textContent=initial.notice;linkNotice.hidden=false;}
  const numberFormat=new Intl.NumberFormat('en-US',{maximumFractionDigits:6});
  const moneyFormat=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2});
  document.getElementById('token-price').textContent='$'+config.tokenPriceUSD;
  document.getElementById('amount-bounds').textContent='$'+numberFormat.format(Number(config.minimumUSD))+'–$'+numberFormat.format(Number(config.maximumUSD))+' equivalent';
  document.querySelectorAll('[data-checkout-network]').forEach(el=>{el.textContent=config.network||'Solana';});
  document.querySelectorAll('[data-checkout-price]').forEach(el=>{el.textContent='$'+config.tokenPriceUSD;});
  function render(showError=true){
    currentQuote=quote(amount.value,selected,config);
    symbol.textContent=selected;
    error.textContent=(!currentQuote.ok&&showError)?currentQuote.error:'';
    amount.setAttribute('aria-invalid',String(!currentQuote.ok));
    amount.parentElement.classList.toggle('has-error',!currentQuote.ok&&showError);
    receive.textContent=currentQuote.ok?numberFormat.format(Number(currentQuote.tokens)):'—';
    usd.textContent=currentQuote.ok?moneyFormat.format(Number(currentQuote.usd)):'—';
    reviewButton.disabled=!currentQuote.ok;
    document.getElementById('rate-note').textContent=selected==='SOL'?'Illustrative rate: 1 SOL = $'+numberFormat.format(Number(config.solPriceUSD))+'. Payments disabled.':'Illustrative rates. This preview cannot accept payments.';
  }
  document.querySelectorAll('[data-currency]').forEach(button=>button.addEventListener('click',()=>{
    const previous=currentQuote&&currentQuote.ok?currentQuote.usd:'100';
    selected=button.dataset.currency;
    document.querySelectorAll('[data-currency]').forEach(b=>{b.classList.toggle('is-active',b===button);b.setAttribute('aria-pressed',String(b===button));});
    amount.value=fromUSD(previous,selected,config);render();
  }));
  document.querySelectorAll('[data-usd]').forEach(button=>button.addEventListener('click',()=>{amount.value=fromUSD(button.dataset.usd,selected,config);render();}));
  amount.addEventListener('input',()=>render(true));
  form.addEventListener('submit',event=>{
    event.preventDefault();render();
    if(!currentQuote.ok){amount.focus();return;}
    document.getElementById('review-pay').textContent=new Intl.NumberFormat('en-US',{maximumFractionDigits:CURRENCIES[selected].decimals}).format(Number(currentQuote.amount))+' '+selected;
    document.getElementById('review-receive').textContent=numberFormat.format(Number(currentQuote.tokens))+' $PRIME';
    form.hidden=true;review.hidden=false;
    document.getElementById('step-one').classList.remove('is-current');document.getElementById('step-two').classList.add('is-current');
    document.getElementById('review-title').focus({preventScroll:true});
    document.getElementById('calculator').scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  });
  document.getElementById('edit-purchase').addEventListener('click',()=>{
    review.hidden=true;form.hidden=false;
    document.getElementById('step-one').classList.add('is-current');document.getElementById('step-two').classList.remove('is-current');
    copyMessage.textContent='';copy.textContent='Copy demo reference';
    amount.focus({preventScroll:true});
  });
  copy.addEventListener('click',async()=>{
    clearTimeout(copyTimer);
    try{
      if(!navigator.clipboard||!navigator.clipboard.writeText) throw new Error('Unavailable');
      await navigator.clipboard.writeText(DEMO_REFERENCE);
      copyMessage.textContent='Demo reference copied. This is not a payment address.';
      copy.textContent='Copied';
      copyTimer=setTimeout(()=>{copy.textContent='Copy demo reference';},2500);
    }catch{
      copyMessage.textContent='Copy is unavailable here. Select the demo reference above to copy it manually.';
    }
  });
  render(false);
})(typeof window!=='undefined'?window:null);
