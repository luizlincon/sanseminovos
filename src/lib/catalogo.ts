// Sugestões para digitar menos: modelos populares no Brasil e versões comuns.
// Não é a tabela FIPE e não limita nada: o vendedor pode escrever qualquer outro valor.
type Catalogo = Record<string, Record<string, string[]>>;
const v = (s: string) => s.split("|");

export const CARROS: Catalogo = {
  Chevrolet: {
    Onix: v("1.0 Joy|1.0 LT|1.0 Turbo LT|1.0 Turbo LTZ|1.0 Turbo Premier|1.4 LTZ"), "Onix Plus": v("1.0 LT|1.0 Turbo LT|1.0 Turbo LTZ|1.0 Turbo Premier"),
    Tracker: v("1.0 Turbo|1.0 Turbo LT|1.0 Turbo LTZ|1.2 Turbo Premier"), Prisma: v("1.0 Joy|1.0 LT|1.4 LT|1.4 LTZ"), Cruze: v("1.4 Turbo LT|1.4 Turbo LTZ|1.4 Turbo Premier|1.8 LT"),
    S10: v("2.5 LT Flex|2.8 LT Diesel|2.8 LTZ Diesel|2.8 High Country"), Spin: v("1.8 LT|1.8 LTZ|1.8 Premier|1.8 Activ"), Montana: v("1.2 Turbo LT|1.2 Turbo Premier|1.4 LS"), Celta: v("1.0 LS|1.0 LT"),
  },
  Volkswagen: {
    Gol: v("1.0|1.6|1.6 MSI"), Polo: v("1.0 MPI|1.0 TSI Comfortline|1.0 TSI Highline|1.4 GTS|1.6 MSI"), Virtus: v("1.0 TSI Comfortline|1.0 TSI Highline|1.4 TSI|1.6 MSI"),
    "T-Cross": v("1.0 200 TSI|1.0 200 TSI Comfortline|1.4 250 TSI Highline"), Nivus: v("1.0 200 TSI Comfortline|1.0 200 TSI Highline"), Saveiro: v("1.6 Robust|1.6 Trendline|1.6 Cross"),
    Voyage: v("1.0|1.6"), Fox: v("1.0|1.6|1.6 Xtreme"), Jetta: v("1.4 TSI Comfortline|2.0 TSI GLI"), Taos: v("1.4 TSI Comfortline|1.4 TSI Highline"), Amarok: v("2.0 TDI Trendline|3.0 V6 Highline"), "Up!": v("1.0 Move|1.0 TSI"),
  },
  Fiat: {
    Strada: v("1.3 Endurance|1.3 Freedom|1.3 Volcano|1.4 Working|1.0 Turbo Ranch"), Argo: v("1.0|1.0 Drive|1.3 Drive|1.3 Trekking|1.8 HGT"), Mobi: v("1.0 Like|1.0 Easy|1.0 Trekking"),
    Cronos: v("1.0 Drive|1.3 Drive|1.3 Precision|1.8 Precision"), Toro: v("1.3 Turbo Freedom|1.3 Turbo Volcano|1.8 Freedom|2.0 Diesel Ranch"), Pulse: v("1.3 Drive|1.0 Turbo Audace|1.0 Turbo Impetus"),
    Fastback: v("1.0 Turbo Audace|1.0 Turbo Impetus|1.3 Turbo Abarth"), Uno: v("1.0 Vivace|1.0 Way|1.4 Way"), Palio: v("1.0 Attractive|1.0 Fire|1.6 Sporting"), Siena: v("1.0 EL|1.4 EL"),
  },
  Toyota: {
    Corolla: v("1.8 GLi|2.0 XEi|2.0 Altis|1.8 Altis Hybrid"), "Corolla Cross": v("2.0 XR|2.0 XRE|1.8 XRX Hybrid"), Hilux: v("2.7 SR Flex|2.8 SR Diesel|2.8 SRV Diesel|2.8 SRX Diesel"),
    Yaris: v("1.3 XL|1.5 XS|1.5 XLS"), Etios: v("1.3 X|1.3 XS|1.5 XLS"), SW4: v("2.7 SR|2.8 SRX Diesel"),
  },
  Hyundai: {
    HB20: v("1.0 Sense|1.0 Comfort|1.0 Turbo Platinum|1.6 Premium"), HB20S: v("1.0 Comfort|1.0 Turbo Platinum|1.6 Premium"), Creta: v("1.0 Turbo Comfort|1.0 Turbo Limited|1.6 Attitude|2.0 Prestige"), Tucson: v("2.0 GLS|1.6 Turbo GLS"),
  },
  Honda: {
    Civic: v("1.8 LXS|1.8 LXL|2.0 EXR|2.0 Sport|2.0 EXL|1.5 Turbo Touring"), "HR-V": v("1.8 LX|1.8 EX|1.8 EXL|1.5 EXL|1.5 Turbo Touring"), Fit: v("1.4 LX|1.5 EX|1.5 EXL"), City: v("1.5 LX|1.5 EX|1.5 EXL|1.5 Touring"), "WR-V": v("1.5 EX|1.5 EXL"), "CR-V": v("2.0 EXL|1.5 Turbo Touring"),
  },
  Renault: {
    Kwid: v("1.0 Zen|1.0 Intense|1.0 Outsider"), Sandero: v("1.0 Expression|1.0 Zen|1.6 Stepway"), Logan: v("1.0 Zen|1.6 Intense"), Duster: v("1.6 Zen|1.6 Intense|1.3 Turbo Iconic"), Oroch: v("1.6 Pro|1.3 Turbo Outsider"), Captur: v("1.6 Zen|1.3 Turbo Iconic"),
  },
  Jeep: { Renegade: v("1.8 Sport|1.8 Longitude|1.3 T270 Sport|1.3 T270 Longitude|2.0 Diesel Trailhawk"), Compass: v("1.3 T270 Sport|1.3 T270 Longitude|1.3 T270 Limited|2.0 Flex Longitude|2.0 Diesel Limited"), Commander: v("1.3 T270 Limited|2.0 Diesel Overland") },
  Nissan: { Kicks: v("1.6 Sense|1.6 Advance|1.6 Exclusive"), Versa: v("1.6 Sense|1.6 Advance|1.6 Exclusive"), March: v("1.0 S|1.6 SV"), Frontier: v("2.3 Attack|2.3 XE") },
  Ford: { Ka: v("1.0 SE|1.0 SE Plus|1.5 SEL"), "Ka Sedan": v("1.0 SE|1.5 SEL"), EcoSport: v("1.5 SE|1.5 Freestyle|2.0 Titanium"), Ranger: v("2.2 XLS Diesel|3.0 V6 Limited|3.2 XLT Diesel"), Fiesta: v("1.6 SE|1.6 Titanium") },
  Peugeot: { "208": v("1.0 Like|1.0 Turbo Style|1.6 Griffe"), "2008": v("1.6 Allure|1.0 Turbo Griffe") },
  Citroën: { C3: v("1.0 Live|1.0 Feel|1.6 Feel"), "C4 Cactus": v("1.6 Live|1.6 Turbo Shine") },
  Mitsubishi: { L200: v("2.4 Triton Sport GLS|2.4 Triton Sport HPE"), ASX: v("2.0"), "Eclipse Cross": v("1.5 Turbo HPE") },
  BYD: { Dolphin: v("Elétrico|Mini"), "Song Plus": v("DM-i Híbrido"), Seal: v("Elétrico") },
  "Caoa Chery": { "Tiggo 5X": v("1.5 Turbo Pro"), "Tiggo 7": v("1.5 Turbo Pro|1.6 Turbo"), "Tiggo 8": v("1.6 Turbo") },
  BMW: { "320i": v("2.0 Turbo Sport GP|2.0 Turbo M Sport"), X1: v("sDrive20i") },
  "Mercedes-Benz": { "C 180": v("Avantgarde|Exclusive"), "GLA 200": v("Style|Advance") },
  Audi: { A3: v("1.4 TFSI|2.0 TFSI"), Q3: v("1.4 TFSI|2.0 TFSI") },
  Kia: { Sportage: v("2.0 LX|2.0 EX|1.6 Híbrido"), Cerato: v("1.6 SX|2.0 EX") },
};

export const MOTOS: Catalogo = {
  Honda: { "CG 160": v("Start|Fan|Titan|Cargo"), "Biz 125": v("ES|EX"), "Pop 110i": v("ES"), "NXR 160 Bros": v("ESDD"), "XRE 190": v("ABS"), "XRE 300": v("Sahara|Rally|ABS"), "CB 300F": v("Twister ABS|Twister CBS"), "PCX 160": v("CBS|ABS|DLX"), "Elite 125": v("CBS"), "CB 500F": v("ABS") },
  Yamaha: { "Factor 150": v("ED|UBS|DX"), "Fazer 150": v("UBS"), "Fazer 250": v("ABS|FZ25"), "Crosser 150": v("S|Z"), "Lander 250": v("ABS"), "NMax 160": v("ABS"), "Fluo 125": v("ABS"), "MT-03": v("ABS"), "R3": v("ABS") },
  Suzuki: { "Yes 125": v("ED"), "V-Strom 650": v("ABS"), "GSX-S750": v("ABS") },
  Kawasaki: { "Ninja 400": v("ABS"), "Z400": v("ABS"), "Versys 650": v("ABS") },
  Shineray: { "Jet 125": v("SS"), "XY 50": v("Q"), "SHI 175": v("EFI") },
  "Royal Enfield": { "Meteor 350": v("Fireball|Stellar|Supernova"), "Hunter 350": v("Retro|Metro"), "Himalayan 411": v("ABS") },
  BMW: { "G 310 R": v("ABS"), "G 310 GS": v("ABS"), "F 850 GS": v("Premium") },
};

export const catalogo = (tipo: string) => (tipo === "moto" ? MOTOS : CARROS);
