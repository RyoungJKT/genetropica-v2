// Airlines, liveries, fleets and routes of the modelled traffic. The shares are a sketch of who flies
// at Soekarno-Hatta and from which terminal, not a timetable: see timetable.js for how flights are drawn.

/**
 * Aircraft types, seen from above. Lengths in metres.
 * wing: [root leading edge as a fraction of length from the nose, root chord, tip chord, sweep in degrees]
 * eng: engines per side as [fraction of the half span, nacelle length, nacelle width]
 */
export const TYPES = {
	A320: { name: 'Airbus A320', len: 37.6, span: 35.8, fus: 3.95, wing: [0.345, 6.6, 1.5, 27], eng: [[0.33, 4.4, 2.2]], stab: 12.4, fin: 5.9, cls: 'narrow' },
	A20N: { name: 'Airbus A320neo', len: 37.6, span: 35.8, fus: 3.95, wing: [0.345, 6.6, 1.5, 27], eng: [[0.33, 4.7, 2.6]], stab: 12.4, fin: 5.9, cls: 'narrow', sharklet: 1 },
	A21N: { name: 'Airbus A321neo', len: 44.5, span: 35.8, fus: 3.95, wing: [0.37, 6.8, 1.5, 27], eng: [[0.33, 4.7, 2.6]], stab: 12.4, fin: 5.9, cls: 'narrow', sharklet: 1 },
	B738: { name: 'Boeing 737-800', len: 39.5, span: 35.8, fus: 3.76, wing: [0.36, 6.9, 1.4, 27], eng: [[0.3, 4.2, 2.2]], stab: 14.3, fin: 6.4, cls: 'narrow', sharklet: 1 },
	B739: { name: 'Boeing 737-900ER', len: 42.1, span: 35.8, fus: 3.76, wing: [0.38, 6.9, 1.4, 27], eng: [[0.3, 4.2, 2.2]], stab: 14.3, fin: 6.4, cls: 'narrow', sharklet: 1 },
	B38M: { name: 'Boeing 737 MAX 8', len: 39.5, span: 35.9, fus: 3.76, wing: [0.36, 6.9, 1.4, 27], eng: [[0.3, 4.5, 2.5]], stab: 14.3, fin: 6.4, cls: 'narrow', sharklet: 1 },
	B735: { name: 'Boeing 737-500', len: 31.0, span: 28.9, fus: 3.76, wing: [0.36, 6.2, 1.5, 26], eng: [[0.33, 3.6, 2.0]], stab: 12.7, fin: 5.8, cls: 'narrow' },
	B734: { name: 'Boeing 737-400F', len: 36.4, span: 28.9, fus: 3.76, wing: [0.38, 6.2, 1.5, 26], eng: [[0.33, 3.6, 2.0]], stab: 12.7, fin: 5.8, cls: 'narrow' },
	A332: { name: 'Airbus A330-200', len: 58.8, span: 60.3, fus: 5.64, wing: [0.34, 10.6, 2.2, 31], eng: [[0.31, 6.2, 3.2]], stab: 19.4, fin: 9.4, cls: 'wide', sharklet: 1 },
	A333: { name: 'Airbus A330-300', len: 63.7, span: 60.3, fus: 5.64, wing: [0.37, 10.6, 2.2, 31], eng: [[0.31, 6.2, 3.2]], stab: 19.4, fin: 8.9, cls: 'wide', sharklet: 1 },
	A339: { name: 'Airbus A330-900', len: 63.7, span: 64.0, fus: 5.64, wing: [0.37, 10.6, 2.0, 31], eng: [[0.3, 6.6, 3.5]], stab: 19.4, fin: 8.9, cls: 'wide', sharklet: 1 },
	A359: { name: 'Airbus A350-900', len: 66.8, span: 64.75, fus: 5.96, wing: [0.35, 11.6, 2.0, 33], eng: [[0.31, 6.8, 3.6]], stab: 18.7, fin: 9.6, cls: 'wide', sharklet: 1 },
	B77W: { name: 'Boeing 777-300ER', len: 73.9, span: 64.8, fus: 6.2, wing: [0.36, 12.8, 2.2, 32], eng: [[0.3, 7.3, 4.0]], stab: 21.5, fin: 10.3, cls: 'wide' },
	B789: { name: 'Boeing 787-9', len: 62.8, span: 60.1, fus: 5.77, wing: [0.35, 11.0, 1.6, 33], eng: [[0.32, 6.4, 3.5]], stab: 19.8, fin: 9.6, cls: 'wide' },
	B788: { name: 'Boeing 787-8', len: 56.7, span: 60.1, fus: 5.77, wing: [0.34, 11.0, 1.6, 33], eng: [[0.32, 6.4, 3.5]], stab: 19.8, fin: 9.6, cls: 'wide' },
	B744: { name: 'Boeing 747-400F', len: 70.7, span: 64.4, fus: 6.5, wing: [0.33, 14.2, 3.3, 38], eng: [[0.37, 5.6, 2.8], [0.66, 5.4, 2.8]], stab: 22.2, fin: 10.4, cls: 'wide' },
	A388: { name: 'Airbus A380-800', len: 72.7, span: 79.8, fus: 7.1, wing: [0.33, 17.6, 3.4, 34], eng: [[0.33, 6.6, 3.5], [0.62, 6.4, 3.5]], stab: 30.4, fin: 12.6, cls: 'wide' },
	B763: { name: 'Boeing 767-300F', len: 54.9, span: 47.6, fus: 5.03, wing: [0.36, 8.6, 1.8, 31], eng: [[0.33, 5.4, 2.8]], stab: 18.6, fin: 8.6, cls: 'wide' },
	AT76: { name: 'ATR 72-600', len: 27.2, span: 27.05, fus: 2.77, wing: [0.4, 2.6, 1.55, 3], eng: [[0.3, 4.6, 1.3]], stab: 7.3, fin: 4.9, cls: 'prop', prop: 3.93, ttail: 1 },
	CRJX: { name: 'Bombardier CRJ1000', len: 39.1, span: 26.2, fus: 2.69, wing: [0.47, 4.9, 1.2, 28], eng: [], rear: [0.8, 4.0, 1.5], stab: 8.6, fin: 5.2, cls: 'regional', ttail: 1 },
	AJ27: { name: 'COMAC ARJ21-700', len: 33.5, span: 27.3, fus: 3.34, wing: [0.46, 5.4, 1.3, 26], eng: [], rear: [0.78, 4.2, 1.7], stab: 10.0, fin: 5.4, cls: 'regional', ttail: 1 },
	GLF5: { name: 'Gulfstream G550', len: 29.4, span: 28.5, fus: 2.4, wing: [0.46, 5.6, 1.2, 28], eng: [], rear: [0.74, 4.6, 1.5], stab: 10.7, fin: 4.6, cls: 'biz', ttail: 1 },
	C208: { name: 'Cessna 208 Caravan', len: 11.5, span: 15.9, fus: 1.6, wing: [0.3, 2.0, 1.2, 0], eng: [], stab: 6.2, fin: 2.4, cls: 'light', nose: 2.7 },
	C130: { name: 'Lockheed C-130 Hercules', len: 29.8, span: 40.4, fus: 4.3, wing: [0.33, 4.9, 2.6, 0], eng: [[0.25, 4.4, 1.3], [0.5, 4.4, 1.3]], stab: 16.0, fin: 6.2, cls: 'prop', prop: 4.1 },
	HELI: { name: 'Helicopter', len: 12.0, span: 11.0, fus: 2.0, wing: null, eng: [], stab: 2.4, fin: 1.6, cls: 'heli' },
};
// Types reported by ADS-B that draw as one of the models above.
export const TYPE_ALIAS = {
	A319: 'A320', A321: 'A21N', A19N: 'A20N', B737: 'B738', B736: 'B735', B733: 'B735', B39M: 'B739', B37M: 'B38M', B3XM: 'B739',
	A338: 'A332', A35K: 'A359', A343: 'A333', A346: 'A333', B772: 'B77W', B77L: 'B77W', B773: 'B77W', B779: 'B77W', B78X: 'B789',
	B748: 'B744', B74F: 'B744', B762: 'B763', B752: 'B739', B753: 'B739', AT72: 'AT76', AT75: 'AT76', AT45: 'AT76', AT43: 'AT76',
	DH8D: 'AT76', CRJ9: 'CRJX', CRJ7: 'CRJX', E190: 'AJ27', E195: 'AJ27', E170: 'AJ27', E75L: 'AJ27', E290: 'AJ27', E295: 'AJ27', BCS3: 'A320', BCS1: 'AJ27',
	GLEX: 'GLF5', GLF6: 'GLF5', GLF4: 'GLF5', F900: 'GLF5', FA7X: 'GLF5', CL60: 'GLF5', C56X: 'GLF5', C680: 'GLF5', E55P: 'GLF5', H25B: 'GLF5', LJ45: 'GLF5',
	C172: 'C208', PC12: 'C208', BE20: 'C208', B350: 'C208', C212: 'C208', DHC6: 'C208',
	EC35: 'HELI', EC55: 'HELI', B412: 'HELI', B429: 'HELI', A139: 'HELI', AS65: 'HELI', S76: 'HELI', H145: 'HELI', B06: 'HELI', EC30: 'HELI',
};

export function typeSpec(code) {
	return TYPES[code] || TYPES[TYPE_ALIAS[code]] || null;
}

/**
 * Liveries: body, tail (the fin and the paint that wraps the rear fuselage), engines, and an accent
 * for wingtips and the cheat line. `wrap` is how much of the rear fuselage takes the tail colour.
 */
const L = (body, tail, engine, accent, wrap = 0.16) => ({ body, tail, engine, accent, wrap });
const WHITE = '#fbfbf9';

/** [ICAO, IATA, name, radio callsign, terminal zone, registration pattern, livery] */
const AIRLINE_ROWS = [
	['GIA', 'GA', 'Garuda Indonesia', 'Indonesia', 'T3', 'PK-G??', L(WHITE, '#0c5a80', '#f3f5f6', '#19a3b8', 0.2)],
	['CTV', 'QG', 'Citilink', 'Supergreen', 'T1', 'PK-G??', L(WHITE, '#2c8f3f', '#3aa652', '#b5d334', 0.2)],
	['LNI', 'JT', 'Lion Air', 'Lion Inter', 'T1', 'PK-L??', L(WHITE, '#d62329', '#f4f4f2', '#f2831f', 0.18)],
	['BTK', 'ID', 'Batik Air', 'Batik', 'T2', 'PK-L??', L(WHITE, '#7c1f2c', '#f4f4f2', '#c5a14a', 0.24)],
	['SJV', 'IU', 'Super Air Jet', 'Super Jet', 'T1', 'PK-S??', L('#f2f1ec', '#34363b', '#c9b174', '#c9b174', 0.3)],
	['AWQ', 'QZ', 'Indonesia AirAsia', 'Wagon Air', 'T2', 'PK-A??', L('#e0241c', '#e0241c', '#e0241c', '#ffffff', 0)],
	['PAS', 'IP', 'Pelita Air', 'Pelita', 'T3', 'PK-P??', L(WHITE, '#1557a8', '#f4f4f2', '#e2242b', 0.18)],
	['SJY', 'SJ', 'Sriwijaya Air', 'Sriwijaya', 'T1', 'PK-C??', L(WHITE, '#1c3f97', '#1c3f97', '#e2242b', 0.2)],
	['NIH', 'IN', 'NAM Air', 'Nam', 'T1', 'PK-N??', L(WHITE, '#17479e', '#f4f4f2', '#f0b323', 0.18)],
	['TNU', '8B', 'TransNusa', 'Transnusa', 'T1', 'PK-T??', L(WHITE, '#1aa0dc', '#f4f4f2', '#f28c1e', 0.2)],
	['WON', 'IW', 'Wings Air', 'Wings Abadi', 'T1', 'PK-W??', L(WHITE, '#d62329', '#f4f4f2', '#d62329', 0.16)],
	['SIA', 'SQ', 'Singapore Airlines', 'Singapore', 'T3', '9V-S??', L(WHITE, '#1c2a5c', '#f4f4f2', '#c8a550', 0.2)],
	['TGW', 'TR', 'Scoot', 'Scooter', 'T2', '9V-O??', L(WHITE, '#ffd800', '#ffd800', '#1a1a1a', 0.3)],
	['MAS', 'MH', 'Malaysia Airlines', 'Malaysian', 'T3', '9M-M??', L(WHITE, '#102e6b', '#f4f4f2', '#d7202b', 0.18)],
	['AXM', 'AK', 'AirAsia', 'Red Cap', 'T2', '9M-A??', L('#e0241c', '#e0241c', '#e0241c', '#ffffff', 0)],
	['MXD', 'OD', 'Batik Air Malaysia', 'Malindo', 'T2', '9M-L??', L(WHITE, '#7a1d36', '#f4f4f2', '#c5a14a', 0.24)],
	['THA', 'TG', 'Thai Airways', 'Thai', 'T3', 'HS-T??', L(WHITE, '#5a2b86', '#f4f4f2', '#c9a200', 0.22)],
	['CPA', 'CX', 'Cathay Pacific', 'Cathay', 'T3', 'B-L??', L(WHITE, '#005e63', '#f4f4f2', '#8a9396', 0.16)],
	['ANA', 'NH', 'All Nippon Airways', 'All Nippon', 'T3', 'JA8##A', L(WHITE, '#13448f', '#f4f4f2', '#12a5e6', 0.16)],
	['JAL', 'JL', 'Japan Airlines', 'Japan Air', 'T3', 'JA8##J', L(WHITE, '#f3f1ec', '#f4f4f2', '#c9102e', 0)],
	['KAL', 'KE', 'Korean Air', 'Korean Air', 'T3', 'HL7###', L('#a5d3ec', '#a5d3ec', '#a5d3ec', '#16408f', 0)],
	['UAE', 'EK', 'Emirates', 'Emirates', 'T3', 'A6-E??', L(WHITE, '#d51a21', '#f4f4f2', '#b99a5c', 0.14)],
	['QTR', 'QR', 'Qatar Airways', 'Qatari', 'T3', 'A7-B??', L('#e9e9ec', '#8a1538', '#dcdce0', '#8a1538', 0.12)],
	['ETD', 'EY', 'Etihad Airways', 'Etihad', 'T3', 'A6-B??', L('#f1e8d6', '#b98a1c', '#f1e8d6', '#7f6a3c', 0.26)],
	['THY', 'TK', 'Turkish Airlines', 'Turkish', 'T3', 'TC-J??', L(WHITE, '#c8102e', '#f4f4f2', '#c8102e', 0.16)],
	['SVA', 'SV', 'Saudia', 'Saudia', 'T2', 'HZ-AK##', L('#f0e8d2', '#0d5d3b', '#f0e8d2', '#b79a57', 0.24)],
	['CAL', 'CI', 'China Airlines', 'Dynasty', 'T3', 'B-18###', L(WHITE, '#7c8fc0', '#f4f4f2', '#c2185b', 0.2)],
	['EVA', 'BR', 'EVA Air', 'Eva', 'T3', 'B-16###', L(WHITE, '#00694b', '#f4f4f2', '#f2831f', 0.2)],
	['CSN', 'CZ', 'China Southern', 'China Southern', 'T3', 'B-####', L(WHITE, '#0c5fa9', '#f4f4f2', '#d7202b', 0.2)],
	['CES', 'MU', 'China Eastern', 'China Eastern', 'T3', 'B-####', L(WHITE, '#1b3d8c', '#f4f4f2', '#c8102e', 0.14)],
	['CXA', 'MF', 'XiamenAir', 'Xiamen Air', 'T3', 'B-####', L(WHITE, '#1b70b6', '#f4f4f2', '#8fc7ea', 0.2)],
	['PAL', 'PR', 'Philippine Airlines', 'Philippine', 'T3', 'RP-C####', L(WHITE, '#0f3aa6', '#f4f4f2', '#e8b219', 0.18)],
	['CEB', '5J', 'Cebu Pacific', 'Cebu', 'T2', 'RP-C####', L(WHITE, '#f8c300', '#f4f4f2', '#0b86c5', 0.22)],
	['HVN', 'VN', 'Vietnam Airlines', 'Vietnam Airlines', 'T3', 'VN-A###', L('#0b5c82', '#0b5c82', '#0b5c82', '#d7b45f', 0)],
	['VJC', 'VJ', 'VietJet Air', 'Vietjet', 'T2', 'VN-A###', L(WHITE, '#e21937', '#e21937', '#f8c300', 0.22)],
	['QFA', 'QF', 'Qantas', 'Qantas', 'T3', 'VH-E??', L(WHITE, '#e30613', '#f4f4f2', '#e30613', 0.2)],
	['JST', 'JQ', 'Jetstar', 'Jetstar', 'T2', 'VH-V??', L('#dcdfe2', '#ff5a00', '#dcdfe2', '#1a1a1a', 0.16)],
	['KLM', 'KL', 'KLM', 'KLM', 'T3', 'PH-B??', L('#27a6e0', '#f3f5f6', '#27a6e0', '#0b4ea2', 0)],
	['OMA', 'WY', 'Oman Air', 'Oman Air', 'T3', 'A4O-S?', L(WHITE, '#0a8791', '#f4f4f2', '#b8964f', 0.18)],
	['RBA', 'BI', 'Royal Brunei', 'Brunei', 'T3', 'V8-R??', L(WHITE, '#f5d000', '#f4f4f2', '#1a1a1a', 0.2)],
	['IGO', '6E', 'IndiGo', 'IFly', 'T2', 'VT-I??', L(WHITE, '#1b2a80', '#1b2a80', '#12b3e2', 0.2)],
	['ETH', 'ET', 'Ethiopian Airlines', 'Ethiopian', 'T3', 'ET-A??', L(WHITE, '#1f8a3b', '#f4f4f2', '#f2c200', 0.18)],
	['AAR', 'OZ', 'Asiana Airlines', 'Asiana', 'T3', 'HL8###', L(WHITE, '#7b7f86', '#f4f4f2', '#c9102e', 0.14)],
	// Freighters, by night for the most part.
	['MYU', '2Y', 'My Indo Airlines', 'My Indo', 'CARGO', 'PK-M??', L(WHITE, '#1f4e9c', '#f4f4f2', '#e2242b', 0.16)],
	['TMG', 'GM', 'Tri-MG Intra Asia', 'Trigana', 'CARGO', 'PK-Y??', L(WHITE, '#e3342b', '#f4f4f2', '#1a1a1a', 0.16)],
	['BBN', '7B', 'BBN Airlines Indonesia', 'BBN', 'CARGO', 'PK-B??', L(WHITE, '#0d2441', '#f4f4f2', '#3fa9f5', 0.2)],
	['SQC', 'SQ', 'Singapore Airlines Cargo', 'Singcargo', 'CARGO', '9V-SF?', L(WHITE, '#1c2a5c', '#f4f4f2', '#c8a550', 0.2)],
	['CKK', 'CK', 'China Cargo', 'Cargo King', 'CARGO', 'B-####', L(WHITE, '#1b3d8c', '#f4f4f2', '#c8102e', 0.14)],
	['FDX', 'FX', 'FedEx', 'Fedex', 'CARGO', 'N###FE', L(WHITE, '#4d148c', '#f4f4f2', '#ff6600', 0.3)],
];

export const AIRLINES = {};
for (const [icao, iata, name, callsign, zone, reg, livery] of AIRLINE_ROWS) AIRLINES[icao] = { icao, iata, name, callsign, zone, reg, livery };
export const BY_IATA = Object.fromEntries(Object.values(AIRLINES).map((a) => [a.iata, a]));
export const PLAIN_LIVERY = L('#f3f3f0', '#8d98a3', '#e6e8ea', '#8d98a3', 0.12);

export function liveryFor(icao) {
	return AIRLINES[icao]?.livery || PLAIN_LIVERY;
}

/** Airports that appear in the model: code → [city, country code, flight minutes from CGK]. */
export const AIRPORTS = {
	DPS: ['Denpasar', 'ID', 110], SUB: ['Surabaya', 'ID', 90], KNO: ['Medan', 'ID', 140], UPG: ['Makassar', 'ID', 140], YIA: ['Yogyakarta', 'ID', 70],
	SRG: ['Semarang', 'ID', 65], BPN: ['Balikpapan', 'ID', 125], PLM: ['Palembang', 'ID', 65], PDG: ['Padang', 'ID', 105], PKU: ['Pekanbaru', 'ID', 105],
	BTH: ['Batam', 'ID', 100], PNK: ['Pontianak', 'ID', 90], BDJ: ['Banjarmasin', 'ID', 105], LOP: ['Lombok', 'ID', 115], MDC: ['Manado', 'ID', 200],
	SOC: ['Solo', 'ID', 70], TKG: ['Bandar Lampung', 'ID', 45], PGK: ['Pangkal Pinang', 'ID', 65], DJB: ['Jambi', 'ID', 75], BKS: ['Bengkulu', 'ID', 75],
	TJQ: ['Tanjung Pandan', 'ID', 60], MLG: ['Malang', 'ID', 90], DJJ: ['Jayapura', 'ID', 320], AMQ: ['Ambon', 'ID', 215], KOE: ['Kupang', 'ID', 180],
	BTJ: ['Banda Aceh', 'ID', 170], LBJ: ['Labuan Bajo', 'ID', 145], KDI: ['Kendari', 'ID', 170], PLW: ['Palu', 'ID', 160], TTE: ['Ternate', 'ID', 225],
	SOQ: ['Sorong', 'ID', 240], TRK: ['Tarakan', 'ID', 170], AAP: ['Samarinda', 'ID', 130], BWX: ['Banyuwangi', 'ID', 100], TNJ: ['Tanjung Pinang', 'ID', 95],
	GTO: ['Gorontalo', 'ID', 190], SMQ: ['Sampit', 'ID', 95], PKY: ['Palangkaraya', 'ID', 100], DTB: ['Silangit', 'ID', 125], CXP: ['Cilacap', 'ID', 60],
	SIN: ['Singapore', 'SG', 105], KUL: ['Kuala Lumpur', 'MY', 125], PEN: ['Penang', 'MY', 150], JHB: ['Johor Bahru', 'MY', 110], BKK: ['Bangkok', 'TH', 210],
	DMK: ['Bangkok Don Mueang', 'TH', 210], HKG: ['Hong Kong', 'HK', 295], NRT: ['Tokyo Narita', 'JP', 440], HND: ['Tokyo Haneda', 'JP', 445], KIX: ['Osaka', 'JP', 410],
	ICN: ['Seoul', 'KR', 420], PVG: ['Shanghai', 'CN', 365], CAN: ['Guangzhou', 'CN', 300], XMN: ['Xiamen', 'CN', 310], PKX: ['Beijing', 'CN', 430],
	TPE: ['Taipei', 'TW', 320], MNL: ['Manila', 'PH', 250], SGN: ['Ho Chi Minh City', 'VN', 185], HAN: ['Hanoi', 'VN', 280], DOH: ['Doha', 'QA', 525],
	DXB: ['Dubai', 'AE', 495], AUH: ['Abu Dhabi', 'AE', 500], IST: ['Istanbul', 'TR', 720], JED: ['Jeddah', 'SA', 585], MED: ['Madinah', 'SA', 575],
	AMS: ['Amsterdam', 'NL', 840], SYD: ['Sydney', 'AU', 430], MEL: ['Melbourne', 'AU', 410], PER: ['Perth', 'AU', 270], BOM: ['Mumbai', 'IN', 400],
	MCT: ['Muscat', 'OM', 470], BWN: ['Bandar Seri Begawan', 'BN', 145], ADD: ['Addis Ababa', 'ET', 560], DIL: ['Dili', 'TL', 200], ANC: ['Anchorage', 'US', 720],
};

/**
 * Who flies what and where: [airline, share of movements, fleet as [type, weight], routes as "CODE*weight"].
 * Shares need not add up to anything; they are only weights.
 */
const dom1 = 'DPS*9 SUB*9 KNO*7 UPG*6 YIA*4 SRG*4 BPN*4 PLM*4 PDG*4 PKU*4 BTH*4 PNK*4 BDJ*3 LOP*3 MDC*2 SOC*2 TKG*2 PGK*2 DJB*2 BKS*2 MLG*2 BTJ*1 KOE*1 KDI*1 PLW*1 AAP*1 TRK*1 PKY*1 DJJ*1 AMQ*1';
export const OPERATORS = [
	['LNI', 15, 'B739*6 B738*3 B38M*1', dom1],
	['SJV', 12, 'A320*1', dom1],
	['CTV', 12, 'A320*5 A20N*4 AT76*1', dom1 + ' TJQ*2 BWX*1 LBJ*1'],
	['BTK', 12, 'A320*6 B738*4', dom1 + ' SIN*2 KUL*2 TTE*1 SOQ*1 GTO*1'],
	['GIA', 13, 'B738*10 A333*3 A332*1 A339*1 B77W*1', 'DPS*10 SUB*8 KNO*6 UPG*5 YIA*4 SRG*3 BPN*3 PLM*3 PDG*3 PKU*2 BTH*2 PNK*2 LOP*2 MDC*2 SOC*2 DJJ*1 AMQ*1 BTJ*1 LBJ*1 TTE*1 SIN*4 KUL*2 BKK*1 HKG*1 HND*1 ICN*1 PVG*1 CAN*1 SYD*1 MEL*1 JED*2 MED*1 AMS*1 DOH*1'],
	['AWQ', 6, 'A320*1', 'DPS*6 KNO*3 SUB*2 LOP*2 KUL*5 SIN*3 PEN*1 JHB*1 DMK*2 BWN*1'],
	['PAS', 4, 'A320*1', 'DPS*5 SUB*4 YIA*3 BPN*3 PLM*2 PKU*2 PDG*2 KNO*2 BDJ*1 PNK*1 LOP*1 SOQ*1'],
	['SJY', 1.6, 'B738*3 B735*2', 'PGK*3 TJQ*2 PNK*2 UPG*2 DJB*1 SUB*1 KNO*1'],
	['NIH', 0.8, 'B735*1', 'PGK*2 PNK*2 SMQ*1 TJQ*1'],
	['TNU', 1.6, 'A320*3 AJ27*2', 'DPS*4 YIA*2 KUL*2 SIN*2 CAN*1 JHB*1'],
	['WON', 0.5, 'AT76*1', 'CXP*2 TKG*2 TJQ*1'],
	['SIA', 2.6, 'A359*3 B789*3 B738*2 B38M*2', 'SIN*1'],
	['TGW', 1.4, 'A320*3 A21N*2 B788*1', 'SIN*1'],
	['MAS', 1.3, 'B738*4 A333*1', 'KUL*1'],
	['AXM', 1.4, 'A320*4 A21N*1', 'KUL*5 PEN*1 JHB*1'],
	['MXD', 0.8, 'B738*2 B38M*1', 'KUL*1'],
	['THA', 0.5, 'A359*1 B789*1', 'BKK*1'],
	['CPA', 0.6, 'A333*2 A359*1', 'HKG*1'],
	['ANA', 0.5, 'B789*2 B788*1', 'HND*2 NRT*1'],
	['JAL', 0.4, 'B789*1 B788*1', 'NRT*1'],
	['KAL', 0.4, 'A333*1 B789*1', 'ICN*1'],
	['AAR', 0.25, 'A333*1', 'ICN*1'],
	['UAE', 0.7, 'B77W*4 A388*1', 'DXB*1'],
	['QTR', 0.7, 'B77W*2 A359*1 B788*1', 'DOH*1'],
	['ETD', 0.4, 'B789*1', 'AUH*1'],
	['THY', 0.4, 'A359*1 B77W*1', 'IST*1'],
	['SVA', 0.7, 'B77W*2 A333*2 B789*1', 'JED*3 MED*1'],
	['CAL', 0.4, 'A333*1 A359*1', 'TPE*1'],
	['EVA', 0.3, 'A333*1 B789*1', 'TPE*1'],
	['CSN', 0.5, 'A21N*2 B738*1 A333*1', 'CAN*1'],
	['CES', 0.3, 'A320*1 A333*1', 'PVG*1'],
	['CXA', 0.3, 'B738*2 B788*1', 'XMN*1'],
	['PAL', 0.3, 'A21N*1', 'MNL*1'],
	['CEB', 0.3, 'A320*1 A21N*1', 'MNL*1'],
	['HVN', 0.3, 'A21N*1', 'SGN*2 HAN*1'],
	['VJC', 0.3, 'A21N*1', 'SGN*2 HAN*1'],
	['QFA', 0.3, 'A332*2 B738*1', 'SYD*2 MEL*1'],
	['JST', 0.4, 'A21N*2 B788*1', 'PER*2 MEL*1 SYD*1'],
	['KLM', 0.2, 'B77W*1', 'KUL*1'],
	['OMA', 0.2, 'B789*1 B38M*1', 'MCT*1'],
	['RBA', 0.2, 'A20N*1', 'BWN*1'],
	['IGO', 0.3, 'A20N*1 A21N*1', 'BOM*1'],
	['ETH', 0.15, 'B788*1', 'ADD*1'],
];
export const FREIGHTERS = [
	['MYU', 3, 'B734*1', 'SIN*3 BPN*2 UPG*1 BTH*1'],
	['TMG', 3, 'B734*1', 'BPN*2 UPG*2 DJJ*1 SIN*1 PNK*1'],
	['BBN', 2, 'B738*1', 'UPG*2 BPN*1 KNO*1 SUB*1'],
	['SQC', 1, 'B744*1', 'SIN*1'],
	['CKK', 1, 'B77W*1', 'PVG*1'],
	['FDX', 1, 'B763*1', 'CAN*2 SIN*1 ANC*1'],
];

export function parseWeights(text) {
	return text.split(/\s+/).map((part) => {
		const [name, w] = part.split('*');
		return [name, Number(w || 1)];
	});
}
