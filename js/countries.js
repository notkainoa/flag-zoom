/**
 * Flag Zoom — Country Catalog
 *
 * Verified list of 197 sovereign nations / widely recognized states with
 * ISO 3166-1 alpha-2 codes matching REST Countries Flag CDN
 * (https://flags.restcountries.com/v5/...).
 *
 * Each entry:
 *   code    : ISO 3166-1 alpha-2 (lowercase)
 *   name    : Common English name
 *   region  : World region (used as a light strategic hint after wrong guesses)
 *   capital : Primary capital city (shown on win/lose reveal)
 *   aliases : Optional alternate names / abbreviations for forgiving autocomplete
 */
(function (global) {
  'use strict';

  const FZ = (global.FlagZoom = global.FlagZoom || {});

  function flagEmojiFromCode(code) {
    return code
      .toUpperCase()
      .replace(/./g, (ch) => String.fromCodePoint(127397 + ch.charCodeAt(0)));
  }

  function flagPngUrl(code, width = 1280) {
    return `https://flags.restcountries.com/v5/w${width}/${code.toLowerCase()}.png`;
  }

  function flagSvgUrl(code) {
    return `https://flags.restcountries.com/v5/svg/${code.toLowerCase()}.svg`;
  }

  // [code, name, region, capital, aliases?]
  const RAW_COUNTRIES = [
    ['af', 'Afghanistan', 'Asia', 'Kabul'],
    ['al', 'Albania', 'Europe', 'Tirana'],
    ['dz', 'Algeria', 'Africa', 'Algiers'],
    ['ad', 'Andorra', 'Europe', 'Andorra la Vella'],
    ['ao', 'Angola', 'Africa', 'Luanda'],
    ['ag', 'Antigua and Barbuda', 'Americas', "Saint John's"],
    ['ar', 'Argentina', 'Americas', 'Buenos Aires'],
    ['am', 'Armenia', 'Asia', 'Yerevan'],
    ['au', 'Australia', 'Oceania', 'Canberra', ['Oz']],
    ['at', 'Austria', 'Europe', 'Vienna'],
    ['az', 'Azerbaijan', 'Asia', 'Baku'],
    ['bs', 'Bahamas', 'Americas', 'Nassau', ['The Bahamas']],
    ['bh', 'Bahrain', 'Asia', 'Manama'],
    ['bd', 'Bangladesh', 'Asia', 'Dhaka'],
    ['bb', 'Barbados', 'Americas', 'Bridgetown'],
    ['by', 'Belarus', 'Europe', 'Minsk'],
    ['be', 'Belgium', 'Europe', 'Brussels'],
    ['bz', 'Belize', 'Americas', 'Belmopan'],
    ['bj', 'Benin', 'Africa', 'Porto-Novo'],
    ['bt', 'Bhutan', 'Asia', 'Thimphu'],
    ['bo', 'Bolivia', 'Americas', 'Sucre'],
    ['ba', 'Bosnia and Herzegovina', 'Europe', 'Sarajevo', ['Bosnia']],
    ['bw', 'Botswana', 'Africa', 'Gaborone'],
    ['br', 'Brazil', 'Americas', 'Brasília'],
    ['bn', 'Brunei', 'Asia', 'Bandar Seri Begawan', ['Brunei Darussalam']],
    ['bg', 'Bulgaria', 'Europe', 'Sofia'],
    ['bf', 'Burkina Faso', 'Africa', 'Ouagadougou'],
    ['bi', 'Burundi', 'Africa', 'Gitega'],
    ['cv', 'Cabo Verde', 'Africa', 'Praia', ['Cape Verde']],
    ['kh', 'Cambodia', 'Asia', 'Phnom Penh'],
    ['cm', 'Cameroon', 'Africa', 'Yaoundé'],
    ['ca', 'Canada', 'Americas', 'Ottawa'],
    ['cf', 'Central African Republic', 'Africa', 'Bangui', ['CAR']],
    ['td', 'Chad', 'Africa', "N'Djamena"],
    ['cl', 'Chile', 'Americas', 'Santiago'],
    ['cn', 'China', 'Asia', 'Beijing', ['PRC', "People's Republic of China"]],
    ['co', 'Colombia', 'Americas', 'Bogotá'],
    ['km', 'Comoros', 'Africa', 'Moroni'],
    ['cg', 'Republic of the Congo', 'Africa', 'Brazzaville', ['Congo-Brazzaville', 'Congo']],
    ['cd', 'DR Congo', 'Africa', 'Kinshasa', ['Democratic Republic of the Congo', 'DRC', 'Congo-Kinshasa']],
    ['cr', 'Costa Rica', 'Americas', 'San José'],
    ['ci', "Côte d'Ivoire", 'Africa', 'Yamoussoukro', ['Ivory Coast', "Cote d'Ivoire"]],
    ['hr', 'Croatia', 'Europe', 'Zagreb'],
    ['cu', 'Cuba', 'Americas', 'Havana'],
    ['cy', 'Cyprus', 'Europe', 'Nicosia'],
    ['cz', 'Czechia', 'Europe', 'Prague', ['Czech Republic']],
    ['dk', 'Denmark', 'Europe', 'Copenhagen'],
    ['dj', 'Djibouti', 'Africa', 'Djibouti'],
    ['dm', 'Dominica', 'Americas', 'Roseau'],
    ['do', 'Dominican Republic', 'Americas', 'Santo Domingo'],
    ['ec', 'Ecuador', 'Americas', 'Quito'],
    ['eg', 'Egypt', 'Africa', 'Cairo'],
    ['sv', 'El Salvador', 'Americas', 'San Salvador'],
    ['gq', 'Equatorial Guinea', 'Africa', 'Malabo'],
    ['er', 'Eritrea', 'Africa', 'Asmara'],
    ['ee', 'Estonia', 'Europe', 'Tallinn'],
    ['sz', 'Eswatini', 'Africa', 'Mbabane', ['Swaziland']],
    ['et', 'Ethiopia', 'Africa', 'Addis Ababa'],
    ['fj', 'Fiji', 'Oceania', 'Suva'],
    ['fi', 'Finland', 'Europe', 'Helsinki'],
    ['fr', 'France', 'Europe', 'Paris'],
    ['ga', 'Gabon', 'Africa', 'Libreville'],
    ['gm', 'Gambia', 'Africa', 'Banjul', ['The Gambia']],
    ['ge', 'Georgia', 'Asia', 'Tbilisi'],
    ['de', 'Germany', 'Europe', 'Berlin', ['Deutschland']],
    ['gh', 'Ghana', 'Africa', 'Accra'],
    ['gr', 'Greece', 'Europe', 'Athens'],
    ['gd', 'Grenada', 'Americas', "St. George's"],
    ['gt', 'Guatemala', 'Americas', 'Guatemala City'],
    ['gn', 'Guinea', 'Africa', 'Conakry'],
    ['gw', 'Guinea-Bissau', 'Africa', 'Bissau'],
    ['gy', 'Guyana', 'Americas', 'Georgetown'],
    ['ht', 'Haiti', 'Americas', 'Port-au-Prince'],
    ['hn', 'Honduras', 'Americas', 'Tegucigalpa'],
    ['hu', 'Hungary', 'Europe', 'Budapest'],
    ['is', 'Iceland', 'Europe', 'Reykjavik'],
    ['in', 'India', 'Asia', 'New Delhi'],
    ['id', 'Indonesia', 'Asia', 'Jakarta'],
    ['ir', 'Iran', 'Asia', 'Tehran'],
    ['iq', 'Iraq', 'Asia', 'Baghdad'],
    ['ie', 'Ireland', 'Europe', 'Dublin'],
    ['il', 'Israel', 'Asia', 'Jerusalem'],
    ['it', 'Italy', 'Europe', 'Rome'],
    ['jm', 'Jamaica', 'Americas', 'Kingston'],
    ['jp', 'Japan', 'Asia', 'Tokyo'],
    ['jo', 'Jordan', 'Asia', 'Amman'],
    ['kz', 'Kazakhstan', 'Asia', 'Astana'],
    ['ke', 'Kenya', 'Africa', 'Nairobi'],
    ['ki', 'Kiribati', 'Oceania', 'South Tarawa'],
    ['xk', 'Kosovo', 'Europe', 'Pristina'],
    ['kw', 'Kuwait', 'Asia', 'Kuwait City'],
    ['kg', 'Kyrgyzstan', 'Asia', 'Bishkek'],
    ['la', 'Laos', 'Asia', 'Vientiane'],
    ['lv', 'Latvia', 'Europe', 'Riga'],
    ['lb', 'Lebanon', 'Asia', 'Beirut'],
    ['ls', 'Lesotho', 'Africa', 'Maseru'],
    ['lr', 'Liberia', 'Africa', 'Monrovia'],
    ['ly', 'Libya', 'Africa', 'Tripoli'],
    ['li', 'Liechtenstein', 'Europe', 'Vaduz'],
    ['lt', 'Lithuania', 'Europe', 'Vilnius'],
    ['lu', 'Luxembourg', 'Europe', 'Luxembourg'],
    ['mg', 'Madagascar', 'Africa', 'Antananarivo'],
    ['mw', 'Malawi', 'Africa', 'Lilongwe'],
    ['my', 'Malaysia', 'Asia', 'Kuala Lumpur'],
    ['mv', 'Maldives', 'Asia', 'Malé'],
    ['ml', 'Mali', 'Africa', 'Bamako'],
    ['mt', 'Malta', 'Europe', 'Valletta'],
    ['mh', 'Marshall Islands', 'Oceania', 'Majuro'],
    ['mr', 'Mauritania', 'Africa', 'Nouakchott'],
    ['mu', 'Mauritius', 'Africa', 'Port Louis'],
    ['mx', 'Mexico', 'Americas', 'Mexico City'],
    ['fm', 'Micronesia', 'Oceania', 'Palikir', ['Federated States of Micronesia']],
    ['md', 'Moldova', 'Europe', 'Chișinău'],
    ['mc', 'Monaco', 'Europe', 'Monaco'],
    ['mn', 'Mongolia', 'Asia', 'Ulaanbaatar'],
    ['me', 'Montenegro', 'Europe', 'Podgorica'],
    ['ma', 'Morocco', 'Africa', 'Rabat'],
    ['mz', 'Mozambique', 'Africa', 'Maputo'],
    ['mm', 'Myanmar', 'Asia', 'Naypyidaw', ['Burma']],
    ['na', 'Namibia', 'Africa', 'Windhoek'],
    ['nr', 'Nauru', 'Oceania', 'Yaren'],
    ['np', 'Nepal', 'Asia', 'Kathmandu'],
    ['nl', 'Netherlands', 'Europe', 'Amsterdam', ['Holland', 'The Netherlands']],
    ['nz', 'New Zealand', 'Oceania', 'Wellington'],
    ['ni', 'Nicaragua', 'Americas', 'Managua'],
    ['ne', 'Niger', 'Africa', 'Niamey'],
    ['ng', 'Nigeria', 'Africa', 'Abuja'],
    ['kp', 'North Korea', 'Asia', 'Pyongyang', ['DPRK']],
    ['mk', 'North Macedonia', 'Europe', 'Skopje', ['Macedonia']],
    ['no', 'Norway', 'Europe', 'Oslo'],
    ['om', 'Oman', 'Asia', 'Muscat'],
    ['pk', 'Pakistan', 'Asia', 'Islamabad'],
    ['pw', 'Palau', 'Oceania', 'Ngerulmud'],
    ['ps', 'Palestine', 'Asia', 'Ramallah'],
    ['pa', 'Panama', 'Americas', 'Panama City'],
    ['pg', 'Papua New Guinea', 'Oceania', 'Port Moresby', ['PNG']],
    ['py', 'Paraguay', 'Americas', 'Asunción'],
    ['pe', 'Peru', 'Americas', 'Lima'],
    ['ph', 'Philippines', 'Asia', 'Manila'],
    ['pl', 'Poland', 'Europe', 'Warsaw'],
    ['pt', 'Portugal', 'Europe', 'Lisbon'],
    ['qa', 'Qatar', 'Asia', 'Doha'],
    ['ro', 'Romania', 'Europe', 'Bucharest'],
    ['ru', 'Russia', 'Europe', 'Moscow', ['Russian Federation']],
    ['rw', 'Rwanda', 'Africa', 'Kigali'],
    ['kn', 'Saint Kitts and Nevis', 'Americas', 'Basseterre', ['St. Kitts and Nevis']],
    ['lc', 'Saint Lucia', 'Americas', 'Castries', ['St. Lucia']],
    ['vc', 'Saint Vincent and the Grenadines', 'Americas', 'Kingstown', ['St. Vincent']],
    ['ws', 'Samoa', 'Oceania', 'Apia'],
    ['sm', 'San Marino', 'Europe', 'San Marino'],
    ['st', 'São Tomé and Príncipe', 'Africa', 'São Tomé', ['Sao Tome and Principe']],
    ['sa', 'Saudi Arabia', 'Asia', 'Riyadh', ['KSA']],
    ['sn', 'Senegal', 'Africa', 'Dakar'],
    ['rs', 'Serbia', 'Europe', 'Belgrade'],
    ['sc', 'Seychelles', 'Africa', 'Victoria'],
    ['sl', 'Sierra Leone', 'Africa', 'Freetown'],
    ['sg', 'Singapore', 'Asia', 'Singapore'],
    ['sk', 'Slovakia', 'Europe', 'Bratislava'],
    ['si', 'Slovenia', 'Europe', 'Ljubljana'],
    ['sb', 'Solomon Islands', 'Oceania', 'Honiara'],
    ['so', 'Somalia', 'Africa', 'Mogadishu'],
    ['za', 'South Africa', 'Africa', 'Pretoria'],
    ['kr', 'South Korea', 'Asia', 'Seoul', ['Korea', 'Republic of Korea']],
    ['ss', 'South Sudan', 'Africa', 'Juba'],
    ['es', 'Spain', 'Europe', 'Madrid'],
    ['lk', 'Sri Lanka', 'Asia', 'Sri Jayawardenepura Kotte'],
    ['sd', 'Sudan', 'Africa', 'Khartoum'],
    ['sr', 'Suriname', 'Americas', 'Paramaribo'],
    ['se', 'Sweden', 'Europe', 'Stockholm'],
    ['ch', 'Switzerland', 'Europe', 'Bern'],
    ['sy', 'Syria', 'Asia', 'Damascus'],
    ['tw', 'Taiwan', 'Asia', 'Taipei'],
    ['tj', 'Tajikistan', 'Asia', 'Dushanbe'],
    ['tz', 'Tanzania', 'Africa', 'Dodoma'],
    ['th', 'Thailand', 'Asia', 'Bangkok'],
    ['tl', 'Timor-Leste', 'Asia', 'Dili', ['East Timor']],
    ['tg', 'Togo', 'Africa', 'Lomé'],
    ['to', 'Tonga', 'Oceania', "Nuku'alofa"],
    ['tt', 'Trinidad and Tobago', 'Americas', 'Port of Spain'],
    ['tn', 'Tunisia', 'Africa', 'Tunis'],
    ['tr', 'Türkiye', 'Asia', 'Ankara', ['Turkey', 'Turkiye']],
    ['tm', 'Turkmenistan', 'Asia', 'Ashgabat'],
    ['tv', 'Tuvalu', 'Oceania', 'Funafuti'],
    ['ug', 'Uganda', 'Africa', 'Kampala'],
    ['ua', 'Ukraine', 'Europe', 'Kyiv'],
    ['ae', 'United Arab Emirates', 'Asia', 'Abu Dhabi', ['UAE']],
    ['gb', 'United Kingdom', 'Europe', 'London', ['UK', 'Britain', 'Great Britain', 'England']],
    ['us', 'United States', 'Americas', 'Washington, D.C.', ['USA', 'US', 'America', 'United States of America']],
    ['uy', 'Uruguay', 'Americas', 'Montevideo'],
    ['uz', 'Uzbekistan', 'Asia', 'Tashkent'],
    ['vu', 'Vanuatu', 'Oceania', 'Port Vila'],
    ['va', 'Vatican City', 'Europe', 'Vatican City', ['Holy See']],
    ['ve', 'Venezuela', 'Americas', 'Caracas'],
    ['vn', 'Vietnam', 'Asia', 'Hanoi', ['Viet Nam']],
    ['ye', 'Yemen', 'Asia', "Sana'a"],
    ['zm', 'Zambia', 'Africa', 'Lusaka'],
    ['zw', 'Zimbabwe', 'Africa', 'Harare'],
  ];

  // Finer-grained regions for the "same region" hint, so a guess can be:
  // same region, same continent, or far away. Regions sit inside one
  // continent, except the Middle East, which also takes in Egypt and Sudan.
  const SUBREGIONS = {
    'Middle East': 'bh iq ir il jo kw lb om ps qa sa sy tr ae ye eg sd',
    Caucasus: 'am az ge',
    'Central Asia': 'kz kg tj tm uz',
    'South Asia': 'af bd bt in mv np pk lk',
    'East Asia': 'cn jp kp kr mn tw',
    'Southeast Asia': 'bn kh id la my mm ph sg th tl vn',
    'Northern Europe': 'dk ee fi is ie lv lt no se gb',
    'Western Europe': 'at be fr de li lu mc nl ch',
    'Southern Europe': 'al ad ba hr cy gr it xk mt me mk pt sm rs si es va',
    'Eastern Europe': 'by bg cz hu md pl ro ru sk ua',
    'North Africa': 'dz ly ma tn',
    'West Africa': 'bj bf cv ci gm gh gn gw lr ml mr ne ng sn sl tg',
    'Central Africa': 'ao cm cf td cg cd gq ga st',
    'East Africa': 'bi km dj er et ke mg mw mu mz rw sc so ss tz ug zm zw',
    'Southern Africa': 'bw sz ls na za',
    'North America': 'ca mx us',
    'Central America': 'bz cr sv gt hn ni pa',
    Caribbean: 'ag bs bb cu dm do gd ht jm kn lc vc tt',
    'South America': 'ar bo br cl co ec gy py pe sr uy ve',
    'Australia & New Zealand': 'au nz',
    'Pacific Islands': 'fj ki mh fm nr pw pg ws sb to tv vu',
  };
  const SUBREGION_BY_CODE = {};
  for (const [sub, codes] of Object.entries(SUBREGIONS)) {
    for (const c of codes.split(' ')) SUBREGION_BY_CODE[c] = sub;
  }

  FZ.BUILTIN_COUNTRIES = RAW_COUNTRIES.map(([code, name, region, capital, aliases]) => ({
    code,
    name,
    region, // continent
    subregion: SUBREGION_BY_CODE[code] || region,
    capital,
    aliases: aliases || [],
    emoji: flagEmojiFromCode(code),
    flagPng: flagPngUrl(code, 1280),
    flagSvg: flagSvgUrl(code),
  }));

  /**
   * How close a guess is to the answer:
   * 'subregion' (same region), 'continent' (same continent), or 'far'.
   */
  FZ.regionMatch = function regionMatch(guess, target) {
    if (!guess || !target) return 'far';
    if (guess.subregion === target.subregion) return 'subregion';
    if (guess.region === target.region) return 'continent';
    return 'far';
  };

  FZ.flagEmojiFromCode = flagEmojiFromCode;
  FZ.flagPngUrl = flagPngUrl;
  FZ.flagSvgUrl = flagSvgUrl;
})(window);
