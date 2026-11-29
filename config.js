/* Change the confirmed sale terms here before connecting a real checkout.
   Demo is intentionally enforced in this design: a payment address alone cannot enable payments. */
window.PRIME_CONFIG = Object.freeze({
  projectName: 'PRIME',
  ticker: '$PRIME',
  network: 'Solana',
  demo: true,
  tokenPriceUSD: '0.005',
  solPriceUSD: '150',
  minimumUSD: '25',
  maximumUSD: '10000',
  tokenDecimals: 6,
  totalSupply: 1000000000,
  allocations: Object.freeze([
    { name: 'Presale', percent: 40, color: '#d7f726' },
    { name: 'Liquidity', percent: 25, color: '#71c8ec' },
    { name: 'Ecosystem', percent: 20, color: '#ed8eb0' },
    { name: 'Team', percent: 10, color: '#eee9da' },
    { name: 'Reserve', percent: 5, color: '#898f80' }
  ]),
  paymentAddress: null,
  mint: null,
  saleEndsAt: null,
  social: Object.freeze({ x: null, telegram: null })
});
