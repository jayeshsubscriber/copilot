export interface Stock {
  symbol: string;
  name: string;
  instrumentKey: string;
}

// All Nifty 50 stocks (sorted alphabetically by symbol)
export const STOCKS: Stock[] = [
  {
    symbol: 'ADANIENT',
    name: 'Adani Enterprises',
    instrumentKey: 'NSE_EQ|INE423A01024',
  },
  {
    symbol: 'ADANIPORTS',
    name: 'Adani Ports & SEZ',
    instrumentKey: 'NSE_EQ|INE742F01042',
  },
  {
    symbol: 'APOLLOHOSP',
    name: 'Apollo Hospitals',
    instrumentKey: 'NSE_EQ|INE437A01024',
  },
  {
    symbol: 'ASIANPAINT',
    name: 'Asian Paints',
    instrumentKey: 'NSE_EQ|INE021A01026',
  },
  {
    symbol: 'AXISBANK',
    name: 'Axis Bank',
    instrumentKey: 'NSE_EQ|INE238A01034',
  },
  {
    symbol: 'BAJAJ-AUTO',
    name: 'Bajaj Auto',
    instrumentKey: 'NSE_EQ|INE917I01010',
  },
  {
    symbol: 'BAJFINANCE',
    name: 'Bajaj Finance',
    instrumentKey: 'NSE_EQ|INE296A01024',
  },
  {
    symbol: 'BAJAJFINSV',
    name: 'Bajaj Finserv',
    instrumentKey: 'NSE_EQ|INE918I01018',
  },
  {
    symbol: 'BEL',
    name: 'Bharat Electronics',
    instrumentKey: 'NSE_EQ|INE263A01024',
  },
  {
    symbol: 'BPCL',
    name: 'Bharat Petroleum',
    instrumentKey: 'NSE_EQ|INE029A01011',
  },
  {
    symbol: 'BHARTIARTL',
    name: 'Bharti Airtel',
    instrumentKey: 'NSE_EQ|INE397D01024',
  },
  {
    symbol: 'BRITANNIA',
    name: 'Britannia Industries',
    instrumentKey: 'NSE_EQ|INE216A01030',
  },
  {
    symbol: 'CIPLA',
    name: 'Cipla',
    instrumentKey: 'NSE_EQ|INE059A01026',
  },
  {
    symbol: 'COALINDIA',
    name: 'Coal India',
    instrumentKey: 'NSE_EQ|INE522F01014',
  },
  {
    symbol: 'DRREDDY',
    name: "Dr. Reddy's Laboratories",
    instrumentKey: 'NSE_EQ|INE089A01023',
  },
  {
    symbol: 'EICHERMOT',
    name: 'Eicher Motors',
    instrumentKey: 'NSE_EQ|INE066A01021',
  },
  {
    symbol: 'GRASIM',
    name: 'Grasim Industries',
    instrumentKey: 'NSE_EQ|INE047A01021',
  },
  {
    symbol: 'HCLTECH',
    name: 'HCL Technologies',
    instrumentKey: 'NSE_EQ|INE860A01027',
  },
  {
    symbol: 'HDFCBANK',
    name: 'HDFC Bank',
    instrumentKey: 'NSE_EQ|INE040A01034',
  },
  {
    symbol: 'HDFCLIFE',
    name: 'HDFC Life Insurance',
    instrumentKey: 'NSE_EQ|INE795G01014',
  },
  {
    symbol: 'HEROMOTOCO',
    name: 'Hero MotoCorp',
    instrumentKey: 'NSE_EQ|INE158A01026',
  },
  {
    symbol: 'HINDALCO',
    name: 'Hindalco Industries',
    instrumentKey: 'NSE_EQ|INE038A01020',
  },
  {
    symbol: 'HINDUNILVR',
    name: 'Hindustan Unilever',
    instrumentKey: 'NSE_EQ|INE030A01027',
  },
  {
    symbol: 'ICICIBANK',
    name: 'ICICI Bank',
    instrumentKey: 'NSE_EQ|INE090A01021',
  },
  {
    symbol: 'INDUSINDBK',
    name: 'IndusInd Bank',
    instrumentKey: 'NSE_EQ|INE095A01012',
  },
  {
    symbol: 'INFY',
    name: 'Infosys',
    instrumentKey: 'NSE_EQ|INE009A01021',
  },
  {
    symbol: 'ITC',
    name: 'ITC',
    instrumentKey: 'NSE_EQ|INE154A01025',
  },
  {
    symbol: 'JSWSTEEL',
    name: 'JSW Steel',
    instrumentKey: 'NSE_EQ|INE019A01038',
  },
  {
    symbol: 'KOTAKBANK',
    name: 'Kotak Mahindra Bank',
    instrumentKey: 'NSE_EQ|INE237A01028',
  },
  {
    symbol: 'LT',
    name: 'Larsen & Toubro',
    instrumentKey: 'NSE_EQ|INE018A01030',
  },
  {
    symbol: 'M&M',
    name: 'Mahindra & Mahindra',
    instrumentKey: 'NSE_EQ|INE101A01026',
  },
  {
    symbol: 'MARUTI',
    name: 'Maruti Suzuki',
    instrumentKey: 'NSE_EQ|INE585B01010',
  },
  {
    symbol: 'NESTLEIND',
    name: 'Nestle India',
    instrumentKey: 'NSE_EQ|INE239A01016',
  },
  {
    symbol: 'NTPC',
    name: 'NTPC',
    instrumentKey: 'NSE_EQ|INE733E01010',
  },
  {
    symbol: 'ONGC',
    name: 'Oil & Natural Gas Corporation',
    instrumentKey: 'NSE_EQ|INE213A01029',
  },
  {
    symbol: 'POWERGRID',
    name: 'Power Grid Corporation',
    instrumentKey: 'NSE_EQ|INE752E01010',
  },
  {
    symbol: 'RELIANCE',
    name: 'Reliance Industries',
    instrumentKey: 'NSE_EQ|INE002A01018',
  },
  {
    symbol: 'SBILIFE',
    name: 'SBI Life Insurance',
    instrumentKey: 'NSE_EQ|INE123W01016',
  },
  {
    symbol: 'SBIN',
    name: 'State Bank of India',
    instrumentKey: 'NSE_EQ|INE062A01020',
  },
  {
    symbol: 'SHRIRAMFIN',
    name: 'Shriram Finance',
    instrumentKey: 'NSE_EQ|INE721A01013',
  },
  {
    symbol: 'SUNPHARMA',
    name: 'Sun Pharmaceutical',
    instrumentKey: 'NSE_EQ|INE044A01036',
  },
  {
    symbol: 'TATACONSUM',
    name: 'Tata Consumer Products',
    instrumentKey: 'NSE_EQ|INE192A01025',
  },
  {
    symbol: 'TATAMOTORS',
    name: 'Tata Motors',
    instrumentKey: 'NSE_EQ|INE155A01022',
  },
  {
    symbol: 'TATASTEEL',
    name: 'Tata Steel',
    instrumentKey: 'NSE_EQ|INE081A01020',
  },
  {
    symbol: 'TCS',
    name: 'Tata Consultancy Services',
    instrumentKey: 'NSE_EQ|INE467B01029',
  },
  {
    symbol: 'TECHM',
    name: 'Tech Mahindra',
    instrumentKey: 'NSE_EQ|INE669C01036',
  },
  {
    symbol: 'TITAN',
    name: 'Titan Company',
    instrumentKey: 'NSE_EQ|INE280A01028',
  },
  {
    symbol: 'TRENT',
    name: 'Trent',
    instrumentKey: 'NSE_EQ|INE849A01020',
  },
  {
    symbol: 'ULTRACEMCO',
    name: 'UltraTech Cement',
    instrumentKey: 'NSE_EQ|INE481G01011',
  },
  {
    symbol: 'WIPRO',
    name: 'Wipro',
    instrumentKey: 'NSE_EQ|INE075A01022',
  },
];

export const DEFAULT_STOCK = STOCKS.find(s => s.symbol === 'RELIANCE') || STOCKS[0];
