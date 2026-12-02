// ISO 3166-1 alpha-2 <-> ISO numeric (Natural Earth world-atlas feature.id) <-> Continent lookup
// Covers sovereign nations and major territories for consistent world map matching.

export const COUNTRY_RECORDS = [
  ['AF', '004', 'Afghanistan', 'Asia'],
  ['AL', '008', 'Albania', 'Europe'],
  ['DZ', '012', 'Algeria', 'Africa'],
  ['AO', '024', 'Angola', 'Africa'],
  ['AQ', '010', 'Antarctica', 'Antarctica'],
  ['AR', '032', 'Argentina', 'South America'],
  ['AM', '051', 'Armenia', 'Asia'],
  ['AU', '036', 'Australia', 'Oceania'],
  ['AT', '040', 'Austria', 'Europe'],
  ['AZ', '031', 'Azerbaijan', 'Asia'],
  ['BS', '044', 'Bahamas', 'North America'],
  ['BD', '050', 'Bangladesh', 'Asia'],
  ['BY', '112', 'Belarus', 'Europe'],
  ['BE', '056', 'Belgium', 'Europe'],
  ['BZ', '084', 'Belize', 'North America'],
  ['BJ', '204', 'Benin', 'Africa'],
  ['BT', '064', 'Bhutan', 'Asia'],
  ['BO', '068', 'Bolivia', 'South America'],
  ['BA', '070', 'Bosnia and Herzegovina', 'Europe'],
  ['BW', '072', 'Botswana', 'Africa'],
  ['BR', '076', 'Brazil', 'South America'],
  ['BN', '096', 'Brunei', 'Asia'],
  ['BG', '100', 'Bulgaria', 'Europe'],
  ['BF', '854', 'Burkina Faso', 'Africa'],
  ['BI', '108', 'Burundi', 'Africa'],
  ['KH', '116', 'Cambodia', 'Asia'],
  ['CM', '120', 'Cameroon', 'Africa'],
  ['CA', '124', 'Canada', 'North America'],
  ['CF', '140', 'Central African Republic', 'Africa'],
  ['TD', '148', 'Chad', 'Africa'],
  ['CL', '152', 'Chile', 'South America'],
  ['CN', '156', 'China', 'Asia'],
  ['CO', '170', 'Colombia', 'South America'],
  ['CG', '178', 'Congo', 'Africa'],
  ['CD', '180', 'Democratic Republic of the Congo', 'Africa'],
  ['CR', '188', 'Costa Rica', 'North America'],
  ['CI', '384', "Côte d'Ivoire", 'Africa'],
  ['HR', '191', 'Croatia', 'Europe'],
  ['CU', '192', 'Cuba', 'North America'],
  ['CY', '196', 'Cyprus', 'Europe'],
  ['CZ', '203', 'Czechia', 'Europe'],
  ['DK', '208', 'Denmark', 'Europe'],
  ['DJ', '262', 'Djibouti', 'Africa'],
  ['DO', '214', 'Dominican Republic', 'North America'],
  ['EC', '218', 'Ecuador', 'South America'],
  ['EG', '818', 'Egypt', 'Africa'],
  ['SV', '222', 'El Salvador', 'North America'],
  ['GQ', '226', 'Equatorial Guinea', 'Africa'],
  ['ER', '232', 'Eritrea', 'Africa'],
  ['EE', '233', 'Estonia', 'Europe'],
  ['SZ', '748', 'Eswatini', 'Africa'],
  ['ET', '231', 'Ethiopia', 'Africa'],
  ['FJ', '242', 'Fiji', 'Oceania'],
  ['FK', '238', 'Falkland Islands', 'South America'],
  ['FI', '246', 'Finland', 'Europe'],
  ['FR', '250', 'France', 'Europe'],
  ['TF', '260', 'French Southern Territories', 'Antarctica'],
  ['GA', '266', 'Gabon', 'Africa'],
  ['GM', '270', 'Gambia', 'Africa'],
  ['GE', '268', 'Georgia', 'Asia'],
  ['DE', '276', 'Germany', 'Europe'],
  ['GH', '288', 'Ghana', 'Africa'],
  ['GR', '300', 'Greece', 'Europe'],
  ['GL', '304', 'Greenland', 'North America'],
  ['GT', '320', 'Guatemala', 'North America'],
  ['GN', '324', 'Guinea', 'Africa'],
  ['GW', '624', 'Guinea-Bissau', 'Africa'],
  ['GY', '328', 'Guyana', 'South America'],
  ['HT', '332', 'Haiti', 'North America'],
  ['HN', '340', 'Honduras', 'North America'],
  ['HK', '344', 'Hong Kong', 'Asia'],
  ['HU', '348', 'Hungary', 'Europe'],
  ['IS', '352', 'Iceland', 'Europe'],
  ['IN', '356', 'India', 'Asia'],
  ['ID', '360', 'Indonesia', 'Asia'],
  ['IR', '364', 'Iran', 'Asia'],
  ['IQ', '368', 'Iraq', 'Asia'],
  ['IE', '372', 'Ireland', 'Europe'],
  ['IL', '376', 'Israel', 'Asia'],
  ['IT', '380', 'Italy', 'Europe'],
  ['JM', '388', 'Jamaica', 'North America'],
  ['JP', '392', 'Japan', 'Asia'],
  ['JO', '400', 'Jordan', 'Asia'],
  ['KZ', '398', 'Kazakhstan', 'Asia'],
  ['KE', '404', 'Kenya', 'Africa'],
  ['KP', '408', 'North Korea', 'Asia'],
  ['KR', '410', 'South Korea', 'Asia'],
  ['KW', '414', 'Kuwait', 'Asia'],
  ['KG', '417', 'Kyrgyzstan', 'Asia'],
  ['LA', '418', 'Laos', 'Asia'],
  ['LV', '428', 'Latvia', 'Europe'],
  ['LB', '422', 'Lebanon', 'Asia'],
  ['LS', '426', 'Lesotho', 'Africa'],
  ['LR', '430', 'Liberia', 'Africa'],
  ['LY', '434', 'Libya', 'Africa'],
  ['LT', '440', 'Lithuania', 'Europe'],
  ['LU', '442', 'Luxembourg', 'Europe'],
  ['MG', '450', 'Madagascar', 'Africa'],
  ['MW', '454', 'Malawi', 'Africa'],
  ['MY', '458', 'Malaysia', 'Asia'],
  ['ML', '466', 'Mali', 'Africa'],
  ['MR', '478', 'Mauritania', 'Africa'],
  ['MX', '484', 'Mexico', 'North America'],
  ['MD', '498', 'Moldova', 'Europe'],
  ['MN', '496', 'Mongolia', 'Asia'],
  ['ME', '499', 'Montenegro', 'Europe'],
  ['MA', '504', 'Morocco', 'Africa'],
  ['MZ', '508', 'Mozambique', 'Africa'],
  ['MM', '104', 'Myanmar', 'Asia'],
  ['NA', '516', 'Namibia', 'Africa'],
  ['NP', '524', 'Nepal', 'Asia'],
  ['NL', '528', 'Netherlands', 'Europe'],
  ['NC', '540', 'New Caledonia', 'Oceania'],
  ['NZ', '554', 'New Zealand', 'Oceania'],
  ['XK', 'XKX', 'Kosovo', 'Europe'],
  ['NI', '558', 'Nicaragua', 'North America'],
  ['NE', '562', 'Niger', 'Africa'],
  ['NG', '566', 'Nigeria', 'Africa'],
  ['MK', '807', 'North Macedonia', 'Europe'],
  ['NO', '578', 'Norway', 'Europe'],
  ['OM', '512', 'Oman', 'Asia'],
  ['PK', '586', 'Pakistan', 'Asia'],
  ['PS', '275', 'Palestine', 'Asia'],
  ['PA', '591', 'Panama', 'North America'],
  ['PG', '598', 'Papua New Guinea', 'Oceania'],
  ['PY', '600', 'Paraguay', 'South America'],
  ['PE', '604', 'Peru', 'South America'],
  ['PH', '608', 'Philippines', 'Asia'],
  ['PL', '616', 'Poland', 'Europe'],
  ['PT', '620', 'Portugal', 'Europe'],
  ['PR', '630', 'Puerto Rico', 'North America'],
  ['QA', '634', 'Qatar', 'Asia'],
  ['RO', '642', 'Romania', 'Europe'],
  ['RU', '643', 'Russia', 'Europe'],
  ['RW', '646', 'Rwanda', 'Africa'],
  ['SA', '682', 'Saudi Arabia', 'Asia'],
  ['SN', '686', 'Senegal', 'Africa'],
  ['RS', '688', 'Serbia', 'Europe'],
  ['SL', '694', 'Sierra Leone', 'Africa'],
  ['SG', '702', 'Singapore', 'Asia'],
  ['SK', '703', 'Slovakia', 'Europe'],
  ['SI', '705', 'Slovenia', 'Europe'],
  ['SB', '090', 'Solomon Islands', 'Oceania'],
  ['SO', '706', 'Somalia', 'Africa'],
  ['VU', '548', 'Vanuatu', 'Oceania'],
  ['EH', '732', 'Western Sahara', 'Africa'],
  ['ZA', '710', 'South Africa', 'Africa'],
  ['SS', '728', 'South Sudan', 'Africa'],
  ['ES', '724', 'Spain', 'Europe'],
  ['LK', '144', 'Sri Lanka', 'Asia'],
  ['SD', '729', 'Sudan', 'Africa'],
  ['SR', '740', 'Suriname', 'South America'],
  ['SE', '752', 'Sweden', 'Europe'],
  ['CH', '756', 'Switzerland', 'Europe'],
  ['SY', '760', 'Syria', 'Asia'],
  ['TW', '158', 'Taiwan', 'Asia'],
  ['TJ', '762', 'Tajikistan', 'Asia'],
  ['TZ', '834', 'Tanzania', 'Africa'],
  ['TH', '764', 'Thailand', 'Asia'],
  ['TL', '626', 'Timor-Leste', 'Asia'],
  ['TG', '768', 'Togo', 'Africa'],
  ['TT', '780', 'Trinidad and Tobago', 'North America'],
  ['TN', '788', 'Tunisia', 'Africa'],
  ['TR', '792', 'Turkey', 'Asia'],
  ['TM', '795', 'Turkmenistan', 'Asia'],
  ['UG', '800', 'Uganda', 'Africa'],
  ['UA', '804', 'Ukraine', 'Europe'],
  ['AE', '784', 'United Arab Emirates', 'Asia'],
  ['GB', '826', 'United Kingdom', 'Europe'],
  ['US', '840', 'United States', 'North America'],
  ['UY', '858', 'Uruguay', 'South America'],
  ['UZ', '860', 'Uzbekistan', 'Asia'],
  ['VE', '862', 'Venezuela', 'South America'],
  ['VN', '704', 'Vietnam', 'Asia'],
  ['YE', '887', 'Yemen', 'Asia'],
  ['ZM', '894', 'Zambia', 'Africa'],
  ['ZW', '716', 'Zimbabwe', 'Africa'],
];

const BY_ALPHA2 = new Map();
const BY_NUMERIC = new Map();
const BY_NAME = new Map();

for (const [code, numericId, name, continent] of COUNTRY_RECORDS) {
  const rec = { countryCode: code, numericId, name, continent };
  BY_ALPHA2.set(code, rec);
  BY_NUMERIC.set(numericId, rec);
  BY_NAME.set(name.toLowerCase(), rec);
}

// Common aliases returned by Natural Earth or IP APIs
const NAME_ALIASES = new Map([
  ['united states of america', 'US'],
  ['usa', 'US'],
  ['u.s.a.', 'US'],
  ['uk', 'GB'],
  ['great britain', 'GB'],
  ['russian federation', 'RU'],
  ['republic of korea', 'KR'],
  ['korea, republic of', 'KR'],
  ['dem. rep. congo', 'CD'],
  ['democratic republic of congo', 'CD'],
  ['czech republic', 'CZ'],
  ['iran, islamic republic of', 'IR'],
  ['viet nam', 'VN'],
  ['syrian arab republic', 'SY'],
  ['türkiye', 'TR'],
  ['turkiye', 'TR'],
  ['uae', 'AE'],
  ['united republic of tanzania', 'TZ'],
  ['bolivia, plurinational state of', 'BO'],
  ['venezuela, bolivarian republic of', 'VE'],
  ["cote d'ivoire", 'CI'],
  ['ivory coast', 'CI'],
  ['w. sahara', 'EH'],
  ['falkland is.', 'FK'],
  ['fr. s. antarctic lands', 'TF'],
  ['solomon is.', 'SB'],
  ['somaliland', 'SO'],
  ['n. cyprus', 'CY'],
]);

export function resolveCountryMeta({ countryCode = '', numericId = '', country = '' } = {}) {
  const code = String(countryCode || '').trim().toUpperCase();
  if (code && BY_ALPHA2.has(code)) return BY_ALPHA2.get(code);

  const num = String(numericId || '').trim().padStart(3, '0');
  if (numericId !== '' && BY_NUMERIC.has(num)) return BY_NUMERIC.get(num);

  const lowerName = String(country || '').trim().toLowerCase();
  if (lowerName) {
    if (BY_NAME.has(lowerName)) return BY_NAME.get(lowerName);
    const aliasCode = NAME_ALIASES.get(lowerName);
    if (aliasCode && BY_ALPHA2.has(aliasCode)) return BY_ALPHA2.get(aliasCode);
  }
  return null;
}

export function resolveContinent({ countryCode = '', country = '', rawContinent = '' } = {}) {
  const cleanRaw = String(rawContinent || '').trim();
  const meta = resolveCountryMeta({ countryCode, country });
  if (meta?.continent) return meta.continent;
  if (cleanRaw && cleanRaw !== 'Unknown') return cleanRaw;
  if (String(country || '').trim() === 'Local Network') return 'Local Network';
  return 'Unknown';
}

export function normalizeCountryName({ countryCode = '', numericId = '', country = '' } = {}) {
  const meta = resolveCountryMeta({ countryCode, numericId, country });
  if (meta?.name) return meta.name;
  return String(country || '').trim() || 'Unknown';
}
