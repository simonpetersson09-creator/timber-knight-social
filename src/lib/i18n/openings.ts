/** Opening names: each language array follows the order of OPENINGS. Languages without an array use the English names. */
export const OPENINGS: readonly (readonly [id: string, line: string])[] = [
  ["italian", "e4 e5 Nf3 Nc6 Bc4"],
  ["spanish", "e4 e5 Nf3 Nc6 Bb5"],
  ["scotch", "e4 e5 Nf3 Nc6 d4"],
  ["fourKnights", "e4 e5 Nf3 Nc6 Nc3 Nf6"],
  ["petrov", "e4 e5 Nf3 Nf6"],
  ["philidor", "e4 e5 Nf3 d6"],
  ["kingsGambit", "e4 e5 f4"],
  ["vienna", "e4 e5 Nc3"],
  ["sicilian", "e4 c5"],
  ["french", "e4 e6"],
  ["caroKann", "e4 c6"],
  ["scandinavian", "e4 d5"],
  ["pirc", "e4 d6"],
  ["alekhine", "e4 Nf6"],
  ["queensGambit", "d4 d5 c4"],
  ["queensGambitAccepted", "d4 d5 c4 dxc4"],
  ["queensGambitDeclined", "d4 d5 c4 e6"],
  ["slav", "d4 d5 c4 c6"],
  ["london", "d4 d5 Bf4"],
  ["kingsIndian", "d4 Nf6 c4 g6 Nc3 Bg7"],
  ["grunfeld", "d4 Nf6 c4 g6 Nc3 d5"],
  ["nimzoIndian", "d4 Nf6 c4 e6 Nc3 Bb4"],
  ["queensIndian", "d4 Nf6 c4 e6 Nf3 b6"],
  ["dutch", "d4 f5"],
  ["english", "c4"],
  ["reti", "Nf3 d5 c4"],
];

/** Extra move orders that reach an opening already listed above. */
const ALIASES: readonly (readonly [id: string, line: string])[] = [
  ["london", "d4 Nf6 Bf4"],
  ["london", "d4 d5 Nf3 Nf6 Bf4"],
  ["london", "d4 Nf6 Nf3 d5 Bf4"],
  ["fourKnights", "e4 e5 Nf3 Nf6 Nc3 Nc6"],
  ["fourKnights", "e4 e5 Nc3 Nf6 Nf3 Nc6"],
  ["queensGambitDeclined", "d4 Nf6 c4 e6 Nc3 d5"],
  ["queensGambitDeclined", "d4 Nf6 c4 e6 Nf3 d5"],
];

/** The name is shown only while the game is still in its opening. */
export const OPENING_MAX_PLY = 20;

const LINES = [...OPENINGS, ...ALIASES]
  .map(([id, line]) => ({ id, moves: line.split(" ") }))
  .sort((a, b) => b.moves.length - a.moves.length);

/** Finds the most specific known opening that the moves so far began with. */
export function findOpening(sans: readonly string[]): string | null {
  if (sans.length === 0 || sans.length > OPENING_MAX_PLY) return null;
  const played = sans.map((san) => san.replace(/[+#]/g, ""));
  for (const { id, moves } of LINES) {
    if (moves.length <= played.length && moves.every((move, i) => played[i] === move)) return id;
  }
  return null;
}

export function openingName(lang: string, id: string): string {
  const index = OPENINGS.findIndex(([key]) => key === id);
  return OPENING_NAMES[lang]?.[index] ?? OPENING_NAMES["en"]?.[index] ?? "";
}

export const OPENING_NAMES: Record<string, string[]> = {
  "sv": ["Italienskt parti", "Spanskt parti", "Skotskt parti", "Fyrspringarspel", "Ryskt parti", "Philidors försvar", "Kungsgambit", "Wienerparti", "Sicilianskt försvar", "Franskt försvar", "Caro-Kann", "Skandinaviskt försvar", "Pirc-försvar", "Aljechins försvar", "Damgambit", "Antagen damgambit", "Avböjd damgambit", "Slaviskt försvar", "Londonsystemet", "Kungsindiskt försvar", "Grünfeldindiskt försvar", "Nimzoindiskt försvar", "Damindiskt försvar", "Holländskt försvar", "Engelsk öppning", "Rétis öppning"],
  "en": ["Italian Game", "Ruy Lopez", "Scotch Game", "Four Knights Game", "Petrov's Defence", "Philidor Defence", "King's Gambit", "Vienna Game", "Sicilian Defence", "French Defence", "Caro-Kann Defence", "Scandinavian Defence", "Pirc Defence", "Alekhine's Defence", "Queen's Gambit", "Queen's Gambit Accepted", "Queen's Gambit Declined", "Slav Defence", "London System", "King's Indian Defence", "Grünfeld Defence", "Nimzo-Indian Defence", "Queen's Indian Defence", "Dutch Defence", "English Opening", "Réti Opening"],
  "es": ["Apertura italiana", "Apertura española", "Apertura escocesa", "Cuatro caballos", "Defensa Petrov", "Defensa Philidor", "Gambito de rey", "Apertura vienesa", "Defensa siciliana", "Defensa francesa", "Defensa Caro-Kann", "Defensa escandinava", "Defensa Pirc", "Defensa Alekhine", "Gambito de dama", "Gambito de dama aceptado", "Gambito de dama rehusado", "Defensa eslava", "Sistema Londres", "Defensa india de rey", "Defensa Grünfeld", "Defensa nimzoindia", "Defensa india de dama", "Defensa holandesa", "Apertura inglesa", "Apertura Réti"],
  "fr": ["Partie italienne", "Partie espagnole", "Partie écossaise", "Partie des quatre cavaliers", "Défense russe", "Défense Philidor", "Gambit du roi", "Partie viennoise", "Défense sicilienne", "Défense française", "Défense Caro-Kann", "Défense scandinave", "Défense Pirc", "Défense Alekhine", "Gambit dame", "Gambit dame accepté", "Gambit dame refusé", "Défense slave", "Système de Londres", "Défense est-indienne", "Défense Grünfeld", "Défense nimzo-indienne", "Défense ouest-indienne", "Défense hollandaise", "Ouverture anglaise", "Ouverture Réti"],
  "it": ["Partita italiana", "Partita spagnola", "Partita scozzese", "Partita dei quattro cavalli", "Difesa russa", "Difesa Philidor", "Gambetto di re", "Partita viennese", "Difesa siciliana", "Difesa francese", "Difesa Caro-Kann", "Difesa scandinava", "Difesa Pirc", "Difesa Alekhine", "Gambetto di donna", "Gambetto di donna accettato", "Gambetto di donna rifiutato", "Difesa slava", "Sistema di Londra", "Difesa est-indiana", "Difesa Grünfeld", "Difesa nimzo-indiana", "Difesa ovest-indiana", "Difesa olandese", "Partita inglese", "Apertura Réti"],
  "de": ["Italienische Partie", "Spanische Partie", "Schottische Partie", "Vierspringerspiel", "Russische Verteidigung", "Philidor-Verteidigung", "Königsgambit", "Wiener Partie", "Sizilianische Verteidigung", "Französische Verteidigung", "Caro-Kann-Verteidigung", "Skandinavische Verteidigung", "Pirc-Verteidigung", "Aljechin-Verteidigung", "Damengambit", "Angenommenes Damengambit", "Abgelehntes Damengambit", "Slawische Verteidigung", "Londoner System", "Königsindische Verteidigung", "Grünfeld-Indisch", "Nimzo-Indisch", "Damenindische Verteidigung", "Holländische Verteidigung", "Englische Eröffnung", "Réti-Eröffnung"],
  "fi": ["Italialainen peli", "Espanjalainen peli", "Skotlantilainen peli", "Neljän ratsun peli", "Venäläinen peli", "Philidorin puolustus", "Kuningasgambiitti", "Wieniläinen peli", "Sisilialainen puolustus", "Ranskalainen puolustus", "Caro-Kann", "Skandinaavinen puolustus", "Pircin puolustus", "Aljehinin puolustus", "Kuningatargambiitti", "Hyväksytty kuningatargambiitti", "Torjuttu kuningatargambiitti", "Slaavilainen puolustus", "Lontoon järjestelmä", "Kuningasintialainen", "Grünfeld-intialainen", "Nimzointialainen", "Kuningatarintialainen", "Hollantilainen puolustus", "Englantilainen avaus", "Rétin avaus"],
  "no": ["Italiensk parti", "Spansk parti", "Skotsk parti", "Firespringerspill", "Russisk forsvar", "Philidors forsvar", "Kongegambit", "Wienerparti", "Siciliansk forsvar", "Fransk forsvar", "Caro-Kann", "Skandinavisk forsvar", "Pirc-forsvar", "Aljechins forsvar", "Dronninggambit", "Mottatt dronninggambit", "Avslått dronninggambit", "Slavisk forsvar", "Londonsystemet", "Kongeindisk forsvar", "Grünfeldindisk forsvar", "Nimzoindisk forsvar", "Dronningindisk forsvar", "Hollandsk forsvar", "Engelsk åpning", "Rétis åpning"],
  "da": ["Italiensk parti", "Spansk parti", "Skotsk parti", "Firspringerspil", "Russisk forsvar", "Philidors forsvar", "Kongegambit", "Wienerparti", "Siciliansk forsvar", "Fransk forsvar", "Caro-Kann", "Skandinavisk forsvar", "Pirc-forsvar", "Aljechins forsvar", "Dronninggambit", "Modtaget dronninggambit", "Afslået dronninggambit", "Slavisk forsvar", "Londonsystemet", "Kongeindisk forsvar", "Grünfeldindisk forsvar", "Nimzoindisk forsvar", "Dronningeindisk forsvar", "Hollandsk forsvar", "Engelsk åbning", "Rétis åbning"],
  "nl": ["Italiaanse partij", "Spaanse partij", "Schotse partij", "Vierpaardenspel", "Russische verdediging", "Philidor-verdediging", "Koningsgambiet", "Weense partij", "Siciliaanse verdediging", "Franse verdediging", "Caro-Kann", "Scandinavische verdediging", "Pirc-verdediging", "Aljechin-verdediging", "Damegambiet", "Aangenomen damegambiet", "Geweigerd damegambiet", "Slavische verdediging", "Londensysteem", "Konings-Indisch", "Grünfeld-Indisch", "Nimzo-Indisch", "Dame-Indisch", "Hollandse verdediging", "Engelse opening", "Réti-opening"],
  "pt-BR": ["Abertura Italiana", "Abertura Espanhola", "Abertura Escocesa", "Quatro Cavalos", "Defesa Petrov", "Defesa Philidor", "Gambito do Rei", "Abertura Vienense", "Defesa Siciliana", "Defesa Francesa", "Defesa Caro-Kann", "Defesa Escandinava", "Defesa Pirc", "Defesa Alekhine", "Gambito da Dama", "Gambito da Dama Aceito", "Gambito da Dama Recusado", "Defesa Eslava", "Sistema Londres", "Defesa Índia do Rei", "Defesa Grünfeld", "Defesa Nimzoíndia", "Defesa Índia da Dama", "Defesa Holandesa", "Abertura Inglesa", "Abertura Réti"],
  "pt-PT": ["Abertura Italiana", "Abertura Espanhola", "Abertura Escocesa", "Quatro Cavalos", "Defesa Petrov", "Defesa Philidor", "Gambito do Rei", "Abertura Vienense", "Defesa Siciliana", "Defesa Francesa", "Defesa Caro-Kann", "Defesa Escandinava", "Defesa Pirc", "Defesa Alekhine", "Gambito de Dama", "Gambito de Dama Aceite", "Gambito de Dama Recusado", "Defesa Eslava", "Sistema Londres", "Defesa Índia de Rei", "Defesa Grünfeld", "Defesa Nimzo-Índia", "Defesa Índia de Dama", "Defesa Holandesa", "Abertura Inglesa", "Abertura Réti"],
  "pl": ["Partia włoska", "Partia hiszpańska", "Partia szkocka", "Partia czterech skoczków", "Obrona rosyjska", "Obrona Philidora", "Gambit królewski", "Partia wiedeńska", "Obrona sycylijska", "Obrona francuska", "Obrona Caro-Kann", "Obrona skandynawska", "Obrona Pirca", "Obrona Alechina", "Gambit hetmański", "Przyjęty gambit hetmański", "Odrzucony gambit hetmański", "Obrona słowiańska", "System londyński", "Obrona królewsko-indyjska", "Obrona Grünfelda", "Obrona Nimzowitscha", "Obrona hetmańsko-indyjska", "Obrona holenderska", "Partia angielska", "Debiut Rétiego"],
  "tr": ["İtalyan Açılışı", "İspanyol Açılışı", "İskoç Açılışı", "Dört At Açılışı", "Rus Savunması", "Philidor Savunması", "Şah Gambiti", "Viyana Açılışı", "Sicilya Savunması", "Fransız Savunması", "Caro-Kann Savunması", "İskandinav Savunması", "Pirc Savunması", "Alekhine Savunması", "Vezir Gambiti", "Kabul Edilen Vezir Gambiti", "Reddedilen Vezir Gambiti", "Slav Savunması", "Londra Sistemi", "Şah Hint Savunması", "Grünfeld Savunması", "Nimzo-Hint Savunması", "Vezir Hint Savunması", "Hollanda Savunması", "İngiliz Açılışı", "Réti Açılışı"],
  "ru": ["Итальянская партия", "Испанская партия", "Шотландская партия", "Дебют четырёх коней", "Русская партия", "Защита Филидора", "Королевский гамбит", "Венская партия", "Сицилианская защита", "Французская защита", "Защита Каро — Канн", "Скандинавская защита", "Защита Пирца", "Защита Алехина", "Ферзевый гамбит", "Принятый ферзевый гамбит", "Отказанный ферзевый гамбит", "Славянская защита", "Лондонская система", "Староиндийская защита", "Защита Грюнфельда", "Защита Нимцовича", "Новоиндийская защита", "Голландская защита", "Английское начало", "Дебют Рети"],
  "uk": ["Італійська партія", "Іспанська партія", "Шотландська партія", "Дебют чотирьох коней", "Російська партія", "Захист Філідора", "Королівський гамбіт", "Віденська партія", "Сицилійський захист", "Французький захист", "Захист Каро — Канн", "Скандинавський захист", "Захист Пірца", "Захист Алехіна", "Ферзевий гамбіт", "Прийнятий ферзевий гамбіт", "Відхилений ферзевий гамбіт", "Слов'янський захист", "Лондонська система", "Староіндійський захист", "Захист Грюнфельда", "Захист Німцовича", "Новоіндійський захист", "Голландський захист", "Англійський початок", "Дебют Реті"],
  "cs": ["Italská hra", "Španělská hra", "Skotská hra", "Hra čtyř jezdců", "Ruská hra", "Philidorova obrana", "Královský gambit", "Vídeňská hra", "Sicilská obrana", "Francouzská obrana", "Caro-Kannova obrana", "Skandinávská obrana", "Pircova obrana", "Aljechinova obrana", "Dámský gambit", "Přijatý dámský gambit", "Odmítnutý dámský gambit", "Slovanská obrana", "Londýnský systém", "Královská indická obrana", "Grünfeldova indická obrana", "Nimcovičova indická obrana", "Dámská indická obrana", "Holandská obrana", "Anglická hra", "Rétiho hra"],
  "sk": ["Talianska hra", "Španielska hra", "Škótska hra", "Hra štyroch jazdcov", "Ruská hra", "Philidorova obrana", "Kráľovský gambit", "Viedenská hra", "Sicílska obrana", "Francúzska obrana", "Caro-Kannova obrana", "Škandinávska obrana", "Pircova obrana", "Aljechinova obrana", "Dámsky gambit", "Prijatý dámsky gambit", "Odmietnutý dámsky gambit", "Slovanská obrana", "Londýnsky systém", "Kráľovská indická obrana", "Grünfeldova indická obrana", "Nimcovičova indická obrana", "Dámska indická obrana", "Holandská obrana", "Anglická hra", "Rétiho hra"],
  "sl": ["Italijanska otvoritev", "Španska otvoritev", "Škotska otvoritev", "Igra štirih skakačev", "Ruska obramba", "Philidorjeva obramba", "Kraljev gambit", "Dunajska otvoritev", "Sicilijanska obramba", "Francoska obramba", "Caro-Kannova obramba", "Skandinavska obramba", "Pirčeva obramba", "Aljehinova obramba", "Damin gambit", "Sprejeti damin gambit", "Odklonjeni damin gambit", "Slovanska obramba", "Londonski sistem", "Kraljeva indijska obramba", "Grünfeldova obramba", "Nimcovičeva indijska obramba", "Damina indijska obramba", "Nizozemska obramba", "Angleška otvoritev", "Rétijeva otvoritev"],
  "hr": ["Talijanska partija", "Španjolska partija", "Škotska partija", "Igra četiriju skakača", "Ruska obrana", "Philidorova obrana", "Kraljev gambit", "Bečka partija", "Sicilijanska obrana", "Francuska obrana", "Caro-Kann obrana", "Skandinavska obrana", "Pirčeva obrana", "Aljehinova obrana", "Damin gambit", "Primljeni damin gambit", "Odbijeni damin gambit", "Slavenska obrana", "Londonski sustav", "Kraljeva indijska obrana", "Grünfeldova obrana", "Nimcovičeva indijska obrana", "Damina indijska obrana", "Nizozemska obrana", "Englesko otvaranje", "Rétijevo otvaranje"],
  "hu": ["Olasz megnyitás", "Spanyol megnyitás", "Skót megnyitás", "Négyhuszáros játék", "Orosz védelem", "Philidor-védelem", "Királycsel", "Bécsi megnyitás", "Szicíliai védelem", "Francia védelem", "Caro–Kann-védelem", "Skandináv védelem", "Pirc-védelem", "Aljechin-védelem", "Vezércsel", "Elfogadott vezércsel", "Elhárított vezércsel", "Szláv védelem", "Londoni rendszer", "Királyindiai védelem", "Grünfeld-védelem", "Nimzoindiai védelem", "Vezérindiai védelem", "Holland védelem", "Angol megnyitás", "Réti-megnyitás"],
  "ro": ["Partida italiană", "Partida spaniolă", "Partida scoțiană", "Jocul celor patru cai", "Apărarea rusă", "Apărarea Philidor", "Gambitul regelui", "Partida vieneză", "Apărarea siciliană", "Apărarea franceză", "Apărarea Caro-Kann", "Apărarea scandinavă", "Apărarea Pirc", "Apărarea Alehin", "Gambitul damei", "Gambitul damei acceptat", "Gambitul damei refuzat", "Apărarea slavă", "Sistemul Londra", "Apărarea indiană a regelui", "Apărarea Grünfeld", "Apărarea Nimzo-indiană", "Apărarea indiană a damei", "Apărarea olandeză", "Deschiderea engleză", "Deschiderea Réti"],
  "el": ["Ιταλική παρτίδα", "Ισπανική παρτίδα", "Σκωτσέζικη παρτίδα", "Παρτίδα τεσσάρων ίππων", "Ρωσική άμυνα", "Άμυνα Φιλιντόρ", "Γκαμπί του βασιλιά", "Βιεννέζικη παρτίδα", "Σικελική άμυνα", "Γαλλική άμυνα", "Άμυνα Κάρο-Καν", "Σκανδιναβική άμυνα", "Άμυνα Πιρτς", "Άμυνα Αλιέχιν", "Γκαμπί της βασίλισσας", "Αποδεκτό γκαμπί βασίλισσας", "Αρνημένο γκαμπί βασίλισσας", "Σλαβική άμυνα", "Σύστημα Λονδίνου", "Ινδική άμυνα του βασιλιά", "Άμυνα Γκρούνφελντ", "Νιμζοϊνδική άμυνα", "Ινδική άμυνα της βασίλισσας", "Ολλανδική άμυνα", "Αγγλικό άνοιγμα", "Άνοιγμα Ρετί"],
  "ca": ["Obertura italiana", "Obertura espanyola", "Obertura escocesa", "Quatre cavalls", "Defensa Petrov", "Defensa Philidor", "Gambit de rei", "Obertura vienesa", "Defensa siciliana", "Defensa francesa", "Defensa Caro-Kann", "Defensa escandinava", "Defensa Pirc", "Defensa Alekhin", "Gambit de dama", "Gambit de dama acceptat", "Gambit de dama refusat", "Defensa eslava", "Sistema Londres", "Defensa índia de rei", "Defensa Grünfeld", "Defensa nimzoíndia", "Defensa índia de dama", "Defensa holandesa", "Obertura anglesa", "Obertura Réti"],
};
