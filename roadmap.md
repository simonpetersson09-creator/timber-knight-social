## Mjukare sidbyten och återkomst
- [x] Förbered vanliga sidlänkar och uppdatera Hem, Vänner, Statistik och onlineparti direkt vid återkomst utan att tömma innehållet
- [x] 512 tester godkända; webbläsarprov av Hem, Statistik, Vänner, Inställningar, Spela med vän och bibehållet onlinebräde vid återkomst; bygge OK

## Snabbare Vänner och Statistik
- [x] Behåll senaste listor mellan appstarter, hämta vänner med återställd identitet och uppdatera vid återkomst
- [x] Webbläsarprov: vänner och tre listor före färdig profil/nätverk, tom vänlista ersätter sparad och nytt land visar aldrig gamla landets rader; 506 tester godkända och bygge OK

## Snabbare onlinekort på Hem
- [x] Hämta med återställd identitet utan att invänta profilens incheckning; behåll senaste kort mellan appstarter
- [x] Webbläsarprov: kort före färdig profil, kort i ny session före nätverkssvar och borttaget kort efter tomt svar; 502 tester godkända och bygge OK

## Bestående rating
- [x] Ta bort ratingvalet; ignorera äldre ratingnollställningar och skydda ratingen även i Lovable Cloud utan historisk omräkning
- [x] 79 tester godkända; telefonprov av resultat, månad och misslyckande; äldre reset och normal ratingändring verifierade med isolerade migrationstester

## Flaggor och kolumner i topplistor
- [x] Byt profilbild mot flagga och visa Namn, Spelade och Rating med båda siffrorna i orange
- [x] Fyllda exempel på 320/393 px, svenska/engelska/tyska/japanska och öppna/stäng verifierade; 89 tester godkända och bygge OK

## Tydliga statistikperioder
- [x] Ange Alla tider på Hem, egen statistik, Land, Världen och Era möten; månadens lista behåller sin månadsangivelse
- [x] 48 riktade tester godkända; periodtexter och bredd verifierade i telefonstorlek, bygge OK

## Tydligare nollställning
- [x] Välj egna resultat och Månadens flitigaste var för sig; rating är nu bestående
- [x] Förklara ratingen bättre – avböjt av användaren 17 dec; ratingen lämnas som den är

## Kompakta topplistor
- [x] Visa fem första plus egen rad med korrekt placering; öppna/stäng varje lista separat
- [x] 48 riktade tester godkända; samtliga tre listor provade med 20 exempelrader, 40 språk kompletterade

## Topplistor – 20 platser och ny ordning
- [x] Alla tre listor begränsade till 20; gränsen provad med 25 kandidater i ett sparat läsprov
- [x] Månadens flitigaste, Land, Världen; egen statistik kvar ovanför, ordningen provad i telefonstorlek

## Statistikmodell 17 december
- [x] Synka avslutsregler för dator, online och server; 13 äldre uppgivna onlinepartier och 7 datorresultat inkluderade utan omrating
- [x] Världen/Land efter rating med spelade; Flitigaste efter månadspartier; egen statistik med val per spelsätt
- [x] 432 tester godkända; verkliga rating-/månadsläsningar, Sveriges landfilter, statistikval samt datoruppgivande och klockförlust verifierade i webbläsaren. Fysisk telefon ej provad; äldre lokalt bortkastade resultat kan inte återskapas.

# Mr B Chess – roadmap (från genomgång av Yatzy, Ludo, Sudoku, Ord)

## Ny spelare saknas i statistiken 1 december
- [x] Identifiera tre loggade schackmatt utan motsvarande datorrating; dagens och 30 dagars appenheter kontrollerade
- [x] Återställ de tre verifierade snabbspelsresultaten i ordning; spelaren har rating 1422, 3 månadspartier och 2 årsvinster, och dubbelleverans ger ingen extra räkning
- [x] 24 riktade ratingtester och riktig statistikfunktion verifierade; full statistikvy kunde inte laddas i ny webbläsarsession på grund av registreringsspärr, men själva listfunktionen returnerar spelaren korrekt

## Oförändrad datorstyrka vid motorfel 1 december
- [x] Pausa vid bestående Stockfish-fel, frys klockan och erbjud Försök igen eller startsidan utan reservdrag; Nybörjare behåller lokal motor
- [x] 89 riktade tester godkända; mobil/iPad verifierade med två misslyckade automatiska försök, ytterligare misslyckad omgång och lyckad manuell återstart med samma ställning/1900. Klockan fryst även vid återgång; fysisk telefon ej provad.

## Diskret vibration och skärmkontroll 1 december
- [x] En lätt bekräftelse vid pjäsplacering, även slag och schack; vibrationsvalet bevarat. 12 riktade tester godkända och e2–e4 med datorrespons verifierat i spelvyn.
- [x] 168 färdigladdade sid-/storleks-/språkprov (sju sidor, sv/en/de/fr/es/ja, 320/393/834/1194 px) utan sidfel eller sidöverflöde. Textvarning för startkortets Stäng var falskt positiv p.g.a. versaler; visuellt verifierat. Vän-/online-/statistikvyer utan laddade privata data verifierar inte fyllda tillstånd; faktisk vibrationskänsla och alla enheter kräver fysisk provning.

## Stockfish-omstart 1 december
- [x] Starta om motorn en gång vid start-/sökfel med oförändrad position och nivå, utan återstart vid avsiktligt avbrott
- [x] 18 tester godkända för omstart, bestående fel och avbruten sökning; framkallat motorfel i spelvyn gav Stockfish-drag efter omstart med bibehållen 1900-inställning och inga sidfel. GPLv3-underlaget har fortfarande ej verifierad exakt byggproveniens; fysisk telefon ej provad.

## Kompletterad felloggning 1 december
- [x] Motorfel och hanterade fel i profil-, vän-, statistik- och onlineflöden rapporteras; avsiktliga avbrott och normala utgångna inbjudningar räknas inte som fel
- [x] Fel sparar ursprunglig tid, sida, språk och app-/webbversion; känsliga uppgifter filtreras före lokal lagring, på servern och vid adminläsning av äldre rapporter
- [x] 371 tester godkända; verkligt framkallat profilfel och motorreservspel verifierade i appen, offlinekö levererad och återläst på servern med bibehållen feltid; direkt serverprov verifierade sekretessfilter; spelregler och adminbehörigheter oförändrade
- [x] Native-version hämtas från installerad app när tillgänglig; fysisk telefon ej provad och äldre skal kan ge okänd version

## Översättningskontroll 1 december
- [x] Granska alla 40 språk för saknade texter och felaktiga namn-/sifferplatshållare
- [x] Rätta äldre färgbeskrivningar, lobbyns giltighetstid och svenska/engelska bannerhänvisningar; rätta turtext för Du och svenska namn som slutar på s/x/z
- [x] 84 språktester godkända; alla 40 språk valda genom appens språkval och kontrollerade på startsida/regler; turtexter verifierade utan sidfel

## Nivåjustering efter granskning 1 december
- [x] Nybörjare undviker enkla pjäsförluster även vid slumpdrag, utan ändrat sökdjup eller slumpandel
- [x] Svår och Proffs använder varsin lokal reservnivå; Stockfish-inställningar och ratingvärden behålls
- [x] 40 upprepade provdrag utan de två tidigare pjäsförlusterna; Nybörjare samt Svår/Proffs med blockerad Stockfish verifierade i spelvyn utan sidfel; fysisk telefon och verklig ratingkalibrering ej verifierade

## Fullständig felsökning 1 december
- [x] 357 tester godkända; dator-/onlineflöden, lagring, rating, statistik och serverbehörigheter granskade
- [x] Samtliga sidor provade; sju huvudsidor på sex språk vid 320/394/834/1194 px, riktigt onlineparti till matt och offline-Medel med återupptagning/ratingåterförsök verifierade utan sidfel
- [x] Rättat offlinekö (lagringsfel, 31+ resultat, identitet, radering, dubbelleverans), sista-drag-baserad 48h-gräns, resultatåterställning, snabbavbrott/parning/utgång, gamla påminnelser, statistikens timeout-/uppgivandefilter och felaktiga lyckade svar vid skrivfel
- [x] Lobby visar riktig nedräkning i stället för 6h-text; utgångna datorkort försvinner med sidan öppen; admininloggning/30-dagarsvy/diagram och publicerad webbs spelspärr verifierade
- [x] Kvarvarande begränsningar dokumenterade: fysisk iOS/Android krävs för annonser, kamera, säker lagring och native-livscykel; tidigare uppskjuten pushkonfiguration oförändrad. Äldre datorrating saknar avslutsorsak och räknas inte om genom gissningar; befintliga appdata raderades inte.

## Draggenomgång och dragtid på partikort
- [x] Ersätt avvisade rutramar med en tydlig dragpil och dragnotation mellan träknapparna, gemensamt för dator och online
- [x] Visa återstående timmar/minuter från serverns dragtidsgräns på aktiva onlinekort utan ändrade tidsregler
- [x] Avslutat lokalt parti samt verkligt onlineparti med drag/readback och pilstegning verifierade; kort och draggenomgång kontrollerade vid 320/394/1194 px, 31 tester godkända

## Kompaktare sidor och stabil laddning
- [x] Komprimera Inställningar utan att dölja val
- [x] Väntande inbjudningar: Avbryt samt Gå till startsidan utan att avbryta inbjudan; riktig väninbjudan och lobby provade
- [x] Behåll vänlistor vid återbesök medan nya siffror hämtas; gemensam profilcache, stabil startsida och reserverade laddningsytor minskar hopp
- [x] Ge statistikens fem översta rutor plats för hela etiketter i två rader
- [x] 69 tester godkända, mobil 320/394 px och sex språk kontrollerade; fysisk telefon inte provad

## Resultat och draggenomgång
- [x] Ta bort Dela resultat från dator- och onlinematcher
- [x] Förtydliga start- och slutruta vid draggenomgång; avslutat provparti, Visa brädet och pilar bakåt/framåt verifierade, 22 tester godkända. Online använder samma markeringar men provades inte separat.

## Tur och statistik 1 december
- [x] Visa tydlig turinformation ovanför onlinebrädet från första draget; båda färgerna och turbyte provade i en riktig onlinematch, 320/393/1280 px utan överlapp
- [x] Byt Topplistor till Statistik på startsidan och statistiksidan på alla språk med befintlig översättning
- [x] Säkerställ att Spelade matcher endast räknar färdigspelade resultat, även för äldre lagrade totalsiffror; 82 tester och onlineparti från 0 till 1 efter schackmatt verifierade

## Statistik och uppgivna matcher 1 december
- [x] Ta bort veckans topp 10 från topplistsidan
- [x] Visa Motståndaren gav upp / Du gav upp i onlinematchens resultatruta, utan ändrade spelregler; översatt på 40 språk och mobilprovat
- [x] Kontrollera livstidsstatistik, resultatregistrering och uppdatering: 312 tester, dator-/onlineavslut och uppgivande i preview, beständiga totalsiffror och deduplicerad datorrating verifierade; fysisk telefon inte provad

## MrB Admin Hub-inloggning 24 nov
- [x] Verifiera `exp.sig` med HMAC-SHA256 och utgångstid på varje adminanrop; vanlig adminnyckel/session och statistikfrågor oförändrade
- [x] Håll hub-token endast i minnet, skicka den med tabell-, diagram-, testenhets- och testnotisanrop samt behåll den mellan adminsidorna
- [x] Tillåt admindokument i iframe; giltig, felaktigt signerad och utgången token testad, 302 tester och typkontroll passerar

## Plattformsoberoende native-offlinebygge 24 nov
- [x] Låst Cloudflare-mål och dist/client för offline; prepare stöder även .output/public, medan webbbygget behåller sin tidigare målkonfiguration
- [x] native-offline.mjs sätter CAPACITOR_OFFLINE=1 internt, städar gammal utdata och kör lokala Vite-/Capacitor-binärer genom hela kedjan
- [x] Verifierat med och utan Lovables miljövariabler: en förrenderad sida, 49 lokala resurser och lyckad sync; webbbuild, typkontroll, 297 apptest och tre layouttester passerar
- [ ] Återstår endast bekräftelse av samma kommando på den faktiska MacinCloud-värden och fysiskt native-onlineprov

## Komplett Capacitor-offlinebygge 24 nov
- [x] Förrendera startsidan, skapa och verifiera .output/public/index.html samt paketera Stockfish WASM och maskotbild lokalt
- [x] Behåll CAPACITOR_OFFLINE genom både build och sync; skicka endast paketerade serverfunktionsanrop via native HTTP till publicerad backend
- [x] native:offline, typkontroll, 297 tester och Capacitor sync passerar; Nybörjare och Medel/Stockfish gav datorsvar helt utan externa nätverksresurser
- [x] Delade match-/vänkoder använder publicerad appadress och QR-läsaren accepterar den även i det lokala iOS-/Android-paketet
- [ ] Bekräfta native HTTP-onlineflödet, delade länkar och QR på fysisk iPhone/Android efter Xcode-/Android-bygge; enhetsbrottet kan inte köras i sandlådan

## Annonsval och iPhone-notiser 23 nov
- [ ] Annonsformuläret blockeras av Googles nekade requestConsentInfo på iOS; väntar på användarens svar om publicerat GDPR-/integritetsmeddelande för rätt iOS-app i AdMob
- [x] Globala appnotiser använder 16 px plus env(safe-area-inset-top); mobilprov verifierade slutposition, text och inga sidfel
- [x] Flödesgenomgång: enda Sonner i root täcker samtliga toastanrop på start, inställningar, vänner, online, match och resultatdelning; BoardNotice ligger centrerad på brädet, Modal har säkra marginaler och native push använder iOS systemnotis utan egen toppposition

## Annonsval i TestFlight 23 nov
- [x] Verifierat iOS-fel: Googles requestConsentInfo misslyckas och inställningen dolde då Annonsval; ingången behålls vid statusfel och formuläret förnyar UMP-status samt försöker igen
- [x] Flödesgenomgång: Inställningar är enda formuläringången, public webb visar endast information, NativeHost/UMP/ATT styr inte synligheten, samtliga annonsformat pausas under valet, dataradering bevarar samtycke och backend endast loggar status utan att påverka knappen

## Appikon 23 nov
- [x] Skapa huvudmotiv från startsidans bonde med mörk petrolbakgrund, gulddetaljer och Mr B Chess-text i Yatzys formspråk
- [x] Generera och kontrollera samtliga iOS-, Android- och webbikoner samt säkerställa att de följer med vid Capacitor copy/sync
- [x] Anpassa Androids adaptiva förgrund till samma 80/108-säkra zon som Yatzy; rund/rundad launchermask och samtliga fem densiteter kontrollerade utan beskärning
- [x] Installera den mindre ikonuppsättningen direkt i iOS-projektets Xcode-resurser; 18 poster och 15 identiska RGB-bilder i rätt storlekar verifierade, AppIcon-koppling aktiv

## Matchtest och Yatzy-jämförelse 21 nov
- [x] App Open matchar nu Yatzy: högst 12 sekunders laddning, ingen obligatorisk väntan efter appstart; övriga samtyckes-, spel- och tvåminutersspärrar oförändrade
- [x] 40 kompletta datormatcher med appens verkliga motorer: Nybörjare 9 schackmatt + 1 korrekt tredragupprepning, Medel/Svår/Proffs 10 schackmatt vardera; inga ogiltiga drag eller avbrutna matcher
- [x] 10 serververifierade onlinematcher mellan två separata spelaridentiteter: 5 vit- och 5 svartvinster genom schackmatt, identiskt resultat och PGN hos båda spelarna, inga server- eller klientfel
- Avvikelse: Proffs använde lokal reservmotor vid tre drag under samtidig testbelastning; båda berörda matcherna upprepades isolerat utan reservdrag eller fel. Ett extra helt UI-styrt automationsparti räknas inte som godkänt eftersom klicket stoppades av en inaktiverad ruta

## Återställning vid misslyckad modulinläsning 21 nov
- [x] Safari/Chromium/Firefox-modulimportfel ger en säker engångsomladdning; bestående fel visar återställningsvy utan slinga och Försök igen gör en full omladdning
- [x] Kontrollerat engångsavbrott läkte inställningssidan, bestående avbrott stannade utan nya försök och normal startsida–inställningar-navigering gav inga fel; 279 tester, typkontroll och bygge passerar

## Radera data och annonsval 20 nov
- [x] Servergodkänd radering, beständig återupptagsmarkör för avbruten rensning, säker native-identitet och rensning av lokal/session-cache utan att röra samtycke eller unrelated lagring
- [x] Yatzy-likt Annonsval: visas när UMP kräver det, utfällbar sektion, direkt Google-formulär utan extra UMP/ATT-ruta samt förklaring i webbförhandsvisningen
- [x] 274 tester och typkontroll passerar; mobilprov verifierade avbryt, verklig radering, hemnavigering, ny identitet och bevarat samtycke. Native Google-formulär och Keychain/Keystore återstår på fysisk telefon

## Kontroll av samtliga knappar 20 nov
- [x] Inventerat och provat huvudknappar, länkar, dialoger, inställningar, QR, vänkod, onlinelobby och spelkontroller i mobil förhandsvisning
- [x] Gemensam native-/webbdelning och kopieringsreserv, tydliga felmeddelanden samt dubbeltrycksskydd för online-, vän- och adminkontroller; sex nya delningstester
- [x] 267 tester, typkontroll och mobila centrala flöden passerar utan konsol-/HTTP-fel; fysisk iPhone/Android krävs fortfarande för native kamera, delningsruta och notiser

## Spel på publicerad webb 20 nov
- [x] Publicerad webb visar nedladdningssida och spärrar spelmontering/registrering; Lovable-förhandsvisningen får provspela enligt användarens val
- [x] Identitetsladdningen har egen fail-closed-spärr mot alla dolda webbanrop; två regressionstester och förhandsvisning provad
- [ ] Publicera den nya versionen för att ersätta livewebbens äldre registreringsbeteende

## Skrivskyddad felsökning – nio åtgärder 20 nov
- [x] 1: Datorn återupptar sitt drag efter bakgrundsväxling även utan klocka; verkligt mobilprov gav svart datorrespons
- [x] 2: Publik webb spärrar även adressvarianter innan montering; okända adresser behåller säker 404
- [x] 3: Onlinepollning väntar på varje svar och kör aldrig överlappande läsningar; tidsstyrt regressionstest
- [x] 4: Android-tillbaka och vänstersvep avbryter väntande snabbsökning via samma serveråtgärd som Avbryt; svep provat hem utan konsolfel
- [x] 5: Avtalad oavgjort har beständig slutmarkering och återställs efter lagringsfel; enhetstest och omladdning i appen verifierade
- [x] 6: Promotionsval stängs vid timeout, avslut och revansch; timeout med öppet val mobilprovat
- [x] 7: Datorns tänkstatus rensas vid paus, avslut och revansch; revanschens kontroller mobilprovade
- [x] 8: Ogiltiga logghändelser rensas utan att blockera giltiga efterföljande händelser; regressionstest passerar
- [x] 9: Tidiga fel- och 404-gränser använder valt/enhetens språk efter hydration; SSR- och klienttest passerar
- Verifiering: 259 tester, ren bygglogg samt fem mobila slut-till-slut-scenarier utan sidfel

## Releasegranskning – slutåtgärder U01–U07 20 nov
- [x] U01: Radix-dialoger med fokusfälla, Escape, återfokus och namn; mobilprov utan konsolfel
- [x] U02: 64 rutor med roving fokus, pilar/Enter, pjäsnamn, tillgänglig bondeförvandling och radiospråkval provade
- [x] U03: 44 px-tryckytor; 200 % text på 320/393 px, låg höjd och sidscanning utan overflow eller för små mål
- [x] U04: dragtips endast för Nybörjare-datorn samt 48 timmar per onlinedrag beskrivet på alla 40 språk
- [x] U05: fail-closed webbgate och delad telemetriregistreringsspärr; tester visar ingen spelmontering, identitet eller kö på publik webb
- [x] U06: aktiv/köad Stockfish-sökning avbryts och startar rent; native-/QR-städning samt prioriterad, validerad 100-händelseloggkö testad
- [x] U07: nedladdningsmetadata, ingen Lovable-attribution eller tolv globala pjäsförladdningar; 404 SSR och routing verifierade

## Releasegranskning – säkerhet och drift 20 nov
- [x] S02: 30 minuters HttpOnly-adminsession; inloggning, omladdning, utloggning och borttagning av gammal nyckel provade
- [x] S03: radering anonymiserar spelaren, kontrollerar varje steg och bevarar motståndarens matchhistorik; inställningsflöde och databasprov verifierade
- [x] S04: webb- och testmatcher exkluderas konsekvent från adminstatistik och topplistor; enhets- och databastest verifierade
- [ ] S05: väntar på åtkomst till Apple Developer och Google Play/Cloud för App Attest/Play Integrity; användaren avvaktar
- [x] S06: fyra index verifierade, ägarlås hindrar överlapp och 45-sekundersbudget rapporterar delvis körning
- [x] S07: främmande snabbstatus avvisades i databasprov; riktigt nolländringsjobb svarade noop och obehöriga får 401

## Releasegranskning – annonser och avgränsning 20 nov
- [x] A03: högst 12 sekunders App Open-laddning utan obligatorisk startväntan, kombinerade native-/WebView-livscykler samt ogiltiga sena laddningar testade; fysisk enhet återstår under befintliga nativeprov
- [x] A04: UMP före ATT, generationspärrar för gamla samtyckesflöden och statusbevis utan samtyckessträngar/identifierare testade för iOS/Android; live SDK-/enhetsbevis återstår under befintliga nativeprov
- Avgränsat av användaren: L01 hoppas över (separat integritets-URL), L02/applänkar avvaktar, R01/Stockfish-intyg hoppas över, N01–N05/push senare

## Releasegranskning – spel och online 20 nov
- [x] G05: beständiga klockankare och idempotenta avbrotts-/återupptagningspunkter; exakt tid verifierad i spelvyn efter paus och omladdning
- [x] G06: Stockfish får startställning och samtliga UCI-drag; repetition och bondeförvandling testade
- [x] G07: sparningar, PGN, klockor och statistik valideras/migreras; skadade poster isoleras utan resultaträkning eller krasch
- [x] G09: död progression och delade statistikstandardvärden borttagna; nivå-/lägesstatistik och deduplicering bevarade
- [x] O05: sekvenskydd blockerar gamla lässvar vid polling, egna drag, avmontering och matchbyte; två spelarvyer provade e4/e5
- [x] O06: atomiska och parunika väninbjudningar; samtidiga korsade anrop gav samma match-ID
- [x] O07: databaslåst chattgräns och felhantering; fyra samtidiga meddelanden gav exakt tre godkända
- [x] O08: delad regel exkluderar stängda/uppgivna matcher från samtliga statistikfält
- [x] O10: transaktionell notiskö med unika händelser, låsta leveransförsök och backoff; inbjudan/anslutning/drag köades exakt en gång
- [x] O11: ogiltiga tokens raderas bara med villkor på samma token som faktiskt användes; äldre svar kan inte radera en ny token

## Releasegranskning – nästa tio åtgärder 20 nov
- [x] S01: beständiga hashade kvoter, 750 kB storleksspärr och adminbackoff; åtta fel registrerades och nionde spärrades i 30 minuter, testdata rensades
- [x] S08: säkra produktions- och utvecklingsberoenden; 0 produktionssårbarheter och 0 auditvarningar
- [x] A01: samtyckesval invaliderar App Open, Interstitial och banner före formuläret; gamla laddningar kan inte presenteras
- [x] A02: gemensam single-flight för alla helskärmsannonser och synkron engångsreservation före första await; samtidighetstest passerar
- [ ] L01: appens svenska/engelska text beskriver telemetri och samtliga annonsformat; separat Mrbchess Privacy-projekt är skrivskyddat härifrån och måste uppdateras/publiceras där
- [ ] L02: simon@shiningdays.se och Chess publisherpost i app-ads.txt är införda; numerisk App Store-länk och extern integritetsdomäns app-ads.txt återstår
- [x] L03: Snabbspel och datorfallback översatta på samtliga 40 språk; 41 riktade språktester
- [ ] R01: käll-, GPL-, font- och mediaunderlag dokumenterat; exakt WASM-byggproveniens och distributionsrätt för pjäser/trätexturer/maskot måste bekräftas externt
- [ ] N01: APNs-forwarders, capability och miljöanpassade entitlements klara; FCM-tokenintegration, Apple/APNs-konfiguration och fysisk leverans återstår
- [ ] N02: säker Firebase-CI-kontroll och Android 13-tillstånd klara; google-services.json, Firebase-koppling, Android SDK för byggverifiering och fysisk leverans återstår

## Releasegranskning – första tio åtgärderna 20 nov
- [x] G01: korrekt tredragupprepning samt automatisk 50-/75-dragsregel lokalt och online; delade regeltester och riktiga serverdrag verifierade
- [x] G02: tidsförlust blir oavgjort när motståndaren saknar mattmöjlighet; båda timeoutfallen verifierade mot backend
- [x] G03: blockera lokala och onlinedrag/promotion när tiden är ute; mobilgränssnitt och serveråtgärder provade
- [x] G04: Stockfish-timeout avslutar sökningen, terminerar workern och startar rent vid nästa drag; isolerat test passerat
- [x] G08: slutresultat sparas beständigt och deduplicerat innan pågående spel tas bort; lagringsfel lämnar slutställningen kvar
- [x] O01: datorfallback och Avbryt raderar bara väntande snabbspel, aldrig en match som hunnit aktiveras; backendprov passerat
- [x] O02: snabbmatchning paras ihop i en atomisk databasåtgärd; två samtidiga spelare fick samma aktiva match
- [x] O03: endast aktivt oavgjortförslag från motståndaren kan accepteras; eget/stale svar avvisades i backendprov
- [x] O04: deadline kontrolleras vid drag, oavgjort, uppgivande, chatt och schemalagd städning; samtliga spärrar provade
- [x] O09: högst två oavgjortförslag per spelare sparas lokalt och online; omladdning och backendgräns verifierade

## Releasegranskning C01–C03 (K1–K3)
- [x] Rätta iOS bundle-ID utan att ändra befintligt Android-paket; signering/provisioning verifieras separat i Xcode
- [x] Gör korta/liggande spelvyer spelbara utan överlapp eller kollapsat bräde; normalflöde med rullning, mobilprov och drag verifierade
- [x] Gör 404- och felgränser säkra vid serverrendering; okänd URL ger HTTP 404 i stället för 500

## Snabbspel med onlinesökning 20 nov
- [x] Starta 20 sekunders onlinesökning från startsidans Snabbspel
- [x] Använd vald nivå och klocka om datorn får ta över utan motståndare
- [x] Kontrollera riktig spelare–spelare-matchning och att sen anslutning vinner över fallback

## Eftermatchannons vid samtliga utgångar 20 nov
- [x] Visa samma engångsannons vid Spela igen, Hem, tillbakapil och native tillbaka efter avslutat parti
- [x] Låt offline/no-fill fortsätta navigationen och behåll max ett försök per parti och tvåminutersspärren

## Serverstängning och Yatzy-loggning 20 nov
- [x] Radera väntande/aktiva onlinespel vid Stäng och ta bara bort kortet efter serverbekräftelse; båda mobilprovade och noll databasrader kvar
- [x] Komplettera viktig Yatzy-lik loggning: appstart, globala fel, lokala/onlinepartier, inställningar/statistik och språk
- [x] Testa serverradering, deduplicering och administrationsräkning; leverans av appstart, lobby, onlinestart och stängning bekräftad

## Eget perspektiv och dragpluttar 20 nov
- [x] Säkerställ att spelarens egna pjäser och profil ligger nederst för båda färgerna; svart perspektiv mobilprovat
- [x] Visa dragpluttar endast på Nybörjare; inga dragtips på övriga nivåer, lokalt eller online; Nybörjare/ Medel mobilprovat

## Spelvyn 20 nov
- [x] Ersätt utfällbar draghistorik med två pilar, stega pjäserna ett drag åt gången och begränsa till tio drag bakåt; lokalt och online provspelat
- [x] Visa spelarnamn i stället för pjäsfärg i lokala status- och resultatnotiser; mottagen onlinenotis provad med två spelare
- [x] Byt kvarvarande svenska remitexter till oavgjort; 134 tester godkända
- [x] Genomkörning av spelrutor, bekräftelser och matchnotiser lokalt samt med två separata onlinespelare
- [x] Samma extra remibekräftelse och centrerade skickat/mottaget/avslaget-notiser online; avbryt skickar inget
- [x] Resultatet öppnas först efter att schackmattnotisen har stängts, utan överlapp
- [x] Chatt, avböj/acceptera remi, ge upp, resultat, dragning, promotion och revansch provspelade; 131 tester godkända
- [x] Kompakt promotionsrad med dam, torn, löpare och springare, lokalt och online; springare vald via riktig mobil dragning
- [x] Statisk diskret guldmarkering runt den schackmatte kungen; e8 visuellt verifierad
- [x] Direkt lokal revansch med exakt samma läge, nivå, färg och klocka; Proffs/vit/15+10 provspelat
- [x] Drag och släpp med lyft pjäs och kort mjuk återgång vid ogiltig släppunkt; e2–e5 ogiltigt och e2–e4 giltigt provspelat
- [x] 130 tester passerade; 394/320 px utan sidfel eller horisontellt överflöd
- [x] Utfällbar draghistorik med positionsgranskning efter match, lokalt och online; e4/slutställning provspelade på 320/394 px
- [x] Materialfördel i skålkanten enligt 1/3/3/5/9, endast vid ledning; schackmatt +1 och bondeförvandling testade
- [x] Mjuk schackmarkering som guld-/mahognyring runt kungen, visuellt kontrollerad vid schackmatt
- [x] Tre tänkprickar i datorns namnkort medan den tänker; oförändrad kortbredd provspelad
- [x] Diskreta guldhörn för senaste draget i stället för heltäckande gul yta
- [x] Mjuk kantpuls vid låg tid utan helt rött klockkort; riktig 15-sekundarstid och 320/394 px verifierade
- [x] Tidskort och namnkort med exakt samma höjd (30 px), mätt på 320/394 px
- [x] Centrerad extra bekräftelse innan Föreslå oavgjort skickas eller räknas; avbryt och tvåförslagsspärr provspelade
- [x] Noa, Alva, Kim och Sam med bonde, springare, löpare och krona som nivåikoner (användarbekräftat)
- [x] Fyrkantiga tidskort bredvid respektive namn; runda klockan ovanför knapparna borttagen; provspelat på 320/394 px med alla nivåer
- [x] Utslagen pjäs synlig utan blink från brädet till sin exakta skålplats; 111 mätta bildrutor utan dold pjäs eller tom överlämning
- [x] Centrerade schack- och schackmattnotiser samt stängbart resultat med slutställningen kvar
- [x] Provspelat 320×568, 394×852 och 1280×1800, inklusive schack/matt och resultatgranskning; 119 tester och typkontroll passerade

## Startsida och statistik 20 nov
- [x] Ta bort texten om elfenbenspjäser och återställ mjuk uppåtentré utan omcentrering vid snabbspel
- [x] Byt svenska statistiktexten till Oavgjort och ta bort statistikrutan för två spelare/en enhet
- [x] 50 riktade tester godkända; ofärdigt parti räknar 0, schack matt 1, startsidans totalsiffror/vinstprocent stämmer även efter omladdning; 320/394/430/1280 px utan överflöd

## Google AdMob Android 20 nov
- [x] Android App-ID, App Open, Interstitial och Googles testenheter i utveckling
- [x] AndroidManifest med AdMob App-ID och AD_ID, idempotent vid Capacitor-synk
- [x] Delad UMP/livscykel/logik verifierad; 111 tester samt komplett debug-APK byggd med Mobile Ads 25.4.0 och UMP 4.0.0
- [ ] Fysisk Android-enhet: verifiera UMP, testannonser, bakgrundsåterkomst, no-fill och avbrutna försök

## Google AdMob iOS 20 nov
- [ ] Fysisk iPhone/TestFlight: verifiera UMP/ATT, testannonser, bakgrundsåterkomst, no-fill och avbrutna försök; kräver macOS/Xcode och enhet.

## Kompakta spelval 20 nov
- [x] Behåll de fem bekräftade tidsvalen: ingen klocka, 3+2, 5+0, 10+0 och 15+10
- [x] Komprimera snabbspelspanelen och låt den öppnas nedåt utan att startsidan hoppar uppåt
- [x] Komprimera Spela med vän-sidan och kontrollera mobil/desktop

## Bakgrund och ikon 20 nov
- [x] Matcha bakgrunden mot Yatzy
- [x] Färgmatcha bondeikonen med spelets svarta pjäser och behåll hatt/monokel/kedja
- [x] Gör tidsrutan diskret och ta bort gult fyllnadsutseende; provad i pågående mobilparti

## Statistik och spelvy 20 nov
- [x] Kontrollera att endast färdigspelade partier räknas och samma siffror visas på startsidan och i statistiken; ofärdigt parti räknar 0, matt räknar 1, befintligt undantag för uppgivna partier kvar
- [x] Svep från vänster till höger för att gå tillbaka utan att störa schackdrag; från vänsterkanten, stänger rutor först och sparar pågående parti
- [x] Ta bort mahognyramen och utöka bräde och pjäser med säkra kantmarginaler; verifierat 320/393/430/1280 px
- [x] Rekommendera standardtid 10+0 utan att ändra tidsvalet

## Android och språk – full genomgång 19 nov
- [ ] Skapa och granska Android-projektet, behörigheter, säkerhetsmarginaler och publicerad adress
- [ ] Kontrollera native-delning, haptik, säker identitet, kamera, annonser, notiser och offlinebygge
- [ ] Översätt återstående synliga texter och rätta hårdkodade språkberoende sidor
- [ ] Verifiera samtliga 40 språk, platshållare och centrala mobilflöden

## Klart
- [x] Startsida i Yatzy-stil, färgkoder, 3 öppna nivåer, schackklocka, bondeförvandling, remi, ge upp
- [x] Vibration, konfetti, surfplatta stående/liggande, upp till 3 sparade partier
- [x] 40 språk med automatiskt enhetsspråk och språkmeny
- [x] Träbräde, ebenholts- vs träpjäser, Mr B-färger/typsnitt
- [x] Spel mot dator (3 nivåer) och online; ingen ångra

## Design
- [x] Anpassa startknappar, separat vänspelsida och neutral språkikon
- [x] Yatzy-liknande inställningar med namn och uppladdad profilbild
- [x] Mahognymaskot/appikon utan bakgrund, vänsterlutande svart hatt och monokel med kedja
- [x] Dölj rullningslister utan att hindra scrollning

## Språk
- [ ] iOS-behörighetstexter översatta (när appen paketeras)
- [ ] Sparade onlinepartier (3) när online byggs

## Identitet och profil
- [x] Anonym enhetsidentitet (ingen inloggning), namn (unikt, max 20), spelarnummer om namnlös
- [x] Avatar/profilbild, land med flagga

## Vänner
- [x] Vänkod/QR/länk (vänförfrågan efter onlinematch kommer med online)
- [x] Acceptera/avböj/dra tillbaka/ta bort, online-status
- [x] Vänstatistik (fylls på när onlinepartier finns): vinst/förlust/remi, senaste partier

## Online
- [x] Bjud in vän direkt (push), lobbykod + QR + /join-länk, korsade inbjudningar slås ihop
- [x] Snabbmatch med sökning, faller tillbaka på dator om ingen hittas
- [x] Servern avgör alla drag (fusksäkert), realtid + återanslutning
- [x] Tidsgränser: inaktiv → påminnelse → förlust; ge upp påverkar inte statistik
- [x] Inbjudan gäller 24 h, lobby 6 h; snabbchatt med fasta fraser
- Avstår: väntrum

## Statistik och topplistor
- [x] Partier, vinster, remi, vinstprocent, svit
- [x] Världs-/landstopplista per år, veckans topp 10, månadens flitigaste
- Avstår: veckopriser

## XP och butik (beslut)
- Avstår: XP, butik och värvningsbelöningar

## Notiser
- [x] Push iOS (APNs) + Android (Firebase), fråga vid onlinespel – inte vid start
- [x] Inställningar: din tur, påminnelser, spelpåminnelse efter 7 dagar (kl 18, max 1/vecka)

## Annonser (egna AdMob-ID:n för Chess)
- [x] 1 App Open (appstart), bara på startsidan, aldrig mitt i parti, kräver minst 1 avslutat parti
- [x] Mellanannons efter avslutat parti när spelaren väljer ny match (en per parti, väntar tills stängd)
- Avstår: banner och belöningsannons
- [x] Google-samtycke (UMP) + iOS ATT, ändra annonsval i inställningar, inga annonser på webben
- [x] app-ads.txt på juridiksidan

## Övrigt
- [x] Be om betyg: efter 5 partier, sedan +10, +20, max 3 gånger
- Avstår: nyhets-/uppdateringsrutor
- [x] Inställningar: namn, avatar, land, språk, haptik, notiser, annonsval, nollställ statistik, radera mina data
- [x] Android bakåtknapp (stänger rutor först, minimerar på start), svep bakåt på iOS
- [x] Webben visar bara App Store/Google Play-sida (/join och /legal öppna)
- [x] Ny juridiksida "Mr B Chess Legal" (support, integritet, villkor, app-ads.txt)
- [ ] App-ikon 1024 px + splash, iOS/Android-paket, butikslänkar
- [x] Admin: PIN-skyddad statistik (enheter iOS/Android, 30 dagar, annonser, fel), testenheter exkluderas
- [x] Analys + felrapportering

## Väntar på
- [ ] Notiser skickas först när Firebase kopplas (koden är klar)
- [ ] Butikslänkar när appen finns i App Store/Google Play
- [ ] Bygga iOS/Android-paket på dator (Xcode/Android Studio) efter publicering
- [ ] Riktig app-ads.txt-rad och supportmejl på juridiksidan

## Runda 19 nov
- [x] Enhetliga effekter på startsidans kort
- [x] Integritetsknapp och förbättrad vänsida
- [x] Jämfört server/loggning med Yatzy: transaktionssäker resultatregistrering, deduplicerade återförsök, kompletta historiksiffror, Stockholm-dagar; behåller säker enhetsidentitet och TanStack
- [x] Automatisk iOS-kamerabehörighet via copy/sync (fysisk kamera verifieras efter iOS-paketering)
- [x] Vänkod accepterad och synlig hos två spelare; skapa/gå med via kod och spela till schack matt verifierat
- [x] Centrerat bräde, spelarkort, slagna pjäser och bottenknappar; ingen ångra
- [x] Standardnamn "Spelare 1234", unika namn, land väljs automatiskt
- [x] Drottning bredvid kungen i ikonen
- [x] Snabbspel: 3 nivåer + förklarad schackklocka, inget pjäsval (värd/spelare = mahogny)
- [x] Startsidans kort och Spela med vän-sidan som Yatzy
- [x] Inställningar: inget ljud, inga spelade/vinster; profilbild verifierad

## Fördjupat träbräde
- [x] Fasad träram, djup och kontaktskuggor utan brädets lutning och utan ändrade spelregler
- [x] Alla 64 tryckytor kontrollerade vid 320, 394, 430 och 768 px; drag och brädvändning verifierade för båda färgerna

## Brädförslag 19 nov
- [x] Redovisa datorns faktiska svarstid per nivå
- [x] Tre jämförbara bräden utan pjäser med bredare ram och återhållsamma färgfinishar
- [x] Tre stillbilder skapade för chatten; den tillfälliga sidan är borttagen ur appen
- [x] Användaren har valt förslag 3 – Djup mahogny
- [x] Förslag 3 infört på det riktiga spelbrädet; 64 tryckytor, markeringar, drag och båda spelriktningarna verifierade på fem skärmstorlekar
- [x] Förslag 2 – Sidenmatt infört; 72 tester samt drag, markeringar och 64 tryckytor i båda spelriktningarna verifierade på fem skärmstorlekar

## Admin- och appjämförelse 19 nov
- [x] Jämfört Chess loggning och admininloggning med senaste Yatzy
- [x] Samma adminutseende, sparad adminnyckel, utloggning, 30-dagarstabell, diagram, bästa tider och diagnostik som Yatzy
- [x] Jämfört Chess med Ludo, Sudoku och Ord; verifierade luckor: lokal native-paketering, native-haptik, säkrare enhetslagring, resultatdelning, retention/push-test i admin, nivåstatistik, regelhjälp och sparade annonsval
- [x] Riktig admininloggning, 30 dagar, diagram och 84 automatiska tester verifierade
- Lanseringsluckor att prioritera separat: support@example.com kvar, produktionsannons-ID:n saknas, dataradering behöver felkontroll, integritetstexten behöver kontakt/lagringstider och native-länkar/push/offline kräver enhetstester

## Appjämförelse – punkter 1–3
- [x] 1. Native/offline-bygge, native-haptik, Keychain/Keystore och resultatdelning implementerade
- [x] 2. Admin: retention D1/D7/D30, pågående/väntande matcher, push-testpanel och valbar analysperiod med kvarvarande 30-dagarstabell
- [x] 3. Statistik per nivå/spelform samt hjälp för rockad, en passant, bondeförvandling, patt och klockor
- [x] 89 tester, TypeScript, regelhjälp och statistik i mobilvy samt avslutat parti och resultatdelning verifierade
- [ ] Fysisk iPhone/Android: verifiera Keychain/Keystore, haptik, offlinepaket och faktisk pushleverans (push är inte konfigurerad ännu)

## Pjäsförslag 19 nov
- [x] Fem materialvarianter skapade som kontrollerade stillbilder för chatten; appens pjäser är orörda
- [x] Användaren har valt förslag 2 – Elfenben & ebenholts
- [x] Elfenben och ebenholts införda i befintlig sidovy; 42 språktester samt 64 rutor, 32 pjäser, markeringar och drag med datorsvar verifierade i mobilvyn

## Toppvy för pjäser 19 nov
- [x] Tre toppvyförslag skapade och visuellt kontrollerade i båda pjäsfärgerna; appen är orörd
- [x] Användaren skippar toppvy och behåller sidovyn

## Spelkänsla och pjäsformer 19 nov
- [x] Fem nya formförslag som bilder med oförändrade elfenben-/ebenholtsfärger; appens pjäser väntar på val
- [x] Kompakta symmetriska spelarkort utan blå ram och med materialanpassad aktivmarkering
- [x] Snyggare bottenknappar och säkra marginaler utan horisontellt överflöd
- [x] Längre datorbetänketid och mjuk förflyttningsanimation med bibehållna spelregler
- [x] Inför valt förslag 5 Mr B Signature i samtliga tolv pjäsfiler med oförändrade färger och verifiera spelbarheten
- [x] Ersätt den för förenklade vektortolkningen med realistiska pjäser som troget återger den godkända Signatur-bilden
- [x] Fullbreddsskålar med jämna brädavstånd, tunnare profiler och vänsterfyllning först efter fångstanimationens landning
