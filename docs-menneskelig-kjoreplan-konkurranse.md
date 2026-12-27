# Menneskelig kjøreplan for konkurranser

Denne kjøreplanen beskriver hvordan personer oppretter en organisasjon, registrerer kontoer og gjennomfører tre konkurranser i grensesnittet. Kontooppretting, dommernes vurderinger og handlinger som krever personopplysninger eller faglige avgjørelser utføres av personene selv.

## Roller og ansvar

- **Første organisasjonsadministrator** registrerer organisasjonen og sin egen konto fra registreringssiden. Administratoren oppretter eller tilordner deretter arrangører og dommere i brukeradministrasjonen.
- **Arrangør** konfigurerer konkurransen, åpner påmelding, setter opp dømmesteder, flights og paneler, starter bedømming, lukker rundene, publiserer resultater og setter konkurransen som avsluttet.
- **Brygger** registrerer egen konto, melder på hvert øl i konkurransen og fyller inn stil, navn og alle obligatoriske data.
- **Dommer** registrerer egen konto, oppgir dommerkvalifikasjon ved behov, mottar aktiv dommertilgang fra administrator/arrangør og fyller ut alle tildelte vurderinger.

Vanlige kontoer kan registreres selv, men administrator kan også opprette/administrere brukere. En global rolle (for eksempel BREWER) er ikke det samme som organisasjonsrollen ADMIN, ORGANIZER eller JUDGE. Administratoren må gi arrangørene ORGANIZER-tilgang i organisasjonen og knytte dem til konkurransen mens den er i planleggingsstatus. Dommere må ha JUDGE-tilgang i samme organisasjon, være aktivert som dommere og legges til på dømmested/panel. Panelstyrte runder krever minst to aktive dommere i panelet.

## Før dere begynner

1. Avtal hvem som er organisasjonsadministrator og hvem som er arrangør for hver konkurranse.
2. Avtal minst én brygger og nok dommere til alle panelene. En dommer kan ikke bedømme sitt eget bidrag.
3. Finn organisasjonsnummer (ni siffer), konkurransedatoer, påmeldingsfrist, aktuell typedefinisjonsutgave og stiler.
4. Bestem antall bidrag som går videre per kategori i konkurransene med finaler.
5. Sørg for at alle kjenner sin egen e-post og passord. Kontoer opprettes separat av personene selv.

## 1. Opprett organisasjon og første administrator

1. Første administrator åpner **Opprett konto** og velger organisasjonsregistrering («Opprett organisasjon med administrator»).
2. Fyll inn organisasjonsnavn og organisasjonsnummer. Logo er valgfritt.
3. Fyll inn eget navn, kontaktopplysninger, e-post, passord og bekreftelsesfeltene.
4. Send inn registreringen, logg inn om siden ber om det, og kontroller at organisasjonen og administratortilgangen er opprettet.

Dette er en menneskelig handling fordi den krever organisasjonens identifikasjonsopplysninger og administratorens personlige kontodata.

## 2. Kontoer og tilgang

Hver person gjør dette selv:

1. **Arrangører** oppretter konto fra vanlig registrering og bekrefter e-post/passord.
2. **Bryggere** oppretter konto fra vanlig registrering. Fyll ut bryggernavn i profilen, slik at det vises riktig på bidraget.
3. **Dommere** oppretter konto og fyller inn kvalifikasjon/profilopplysninger.
4. Administrator åpner brukeradministrasjon, oppretter eller finner personene og gir dem organisasjonsrollene ORGANIZER eller JUDGE. Administrator aktiverer dommere som skal bedømme.
5. Arrangøren kontrollerer at dommerne kan velges på dømmested og i panel. Bryggerkontoer trenger ikke organisasjonstilknytning for å sende inn bidrag dersom konkurransen er åpen for alle bryggere.

Ikke del innloggingsopplysninger. Hver bruker skal bedømme med sin egen konto, siden vurderingene lagres med dommeridentitet.

## 3. Felles oppsett for hver konkurranse

Arrangøren gjør dette for hver av de tre konkurransene:

1. Opprett konkurransen med navn, organisasjon, dato, påmeldingsfrist, beskrivelse og ønsket status.
2. Velg typedefinisjonsutgave og eventuelle kategoribegrensninger som konkurransen skal bruke.
3. Velg bedømmingsfaser i rekkefølge og videreføringsantall for innledende og kategorifinale når de fasene finnes.
4. Legg til medarrangører mens konkurransen fortsatt er i planleggingsstatus.
5. Lagre konkurransen i **Planlegging**, gjør klart dømmesteder og paneler, og sett den deretter til **Påmelding**.

Bryggerne åpner konkurransen, oppretter ett bidrag per øl og fyller ut stilspesifikke felt, måledata og eventuelle påkrevde opplysninger. De kontrollerer bidraget før lagring/innsending. Arrangøren kontrollerer at alle bidrag står i riktig stil/kategori og ber bryggeren rette eventuelle feil før bedømming starter.

## 4. Konkurranse A: én runde

### Arrangør

1. Opprett konkurransen med bare én bedømmingsfase (innledende runde).
2. Opprett dømmested(er) for kategoriene og knytt aktive, kvalifiserte dommere med organisasjonstilgang til stedene.
3. Opprett et dommerpanel per ønsket gruppe, velg panelmedlemmer og knytt panelet til dømmestedet.
4. Opprett én innledende runde per dømmested/kategori eller passende gruppe. I UI-et kalles denne runden ofte en flight; flight er en runde, ikke en egen fase.
5. Kontroller at alle bidrag er fordelt, uten duplikater eller utelatelser.
6. Sett konkurransen til **Bedømming** når alle bidrag er fordelt. Dette må gjøres før rundene kan lukkes og før vurderinger kan sendes inn.

### Dommere

1. Logg inn med egen dommerkonto og åpne konkurransen/runden.
2. Bedøm hvert tildelte bidrag, fyll inn poeng og påkrevde kriterier/kommentarer, og lagre.
3. Kontroller at alle egne tildelinger er levert.

### Arrangør avslutter

1. Kontroller at alle panelmedlemmer har levert vurderinger for alle bidrag.
2. Lukk runden. Hvis systemet avviser lukking, finn manglende vurderinger hos dommerne og prøv igjen.
3. Forhåndsvis resultatene og publiser dem.
4. Sett konkurransen til **Avsluttet**.

## 5. Konkurranse B: innledende runde og én type finale

### Arrangør

1. Avklar om «finale» betyr finale per kategori eller én samlet finale. UI-et støtter fasene Innledende, Kategorifinale og Samlet finale i denne rekkefølgen, men ikke hopp direkte fra innledende til samlet finale. Velg Innledende + Kategorifinale for finale per kategori. For samlet finale må Kategorifinale også være konfigurert og gjennomført først.
2. Angi videreføringsantall per kategori for innledende fase.
3. Opprett dømmesteder, dommerpaneler og innledende flights som beskrevet over.
4. Sett konkurransen til **Bedømming**.

### Første bedømmingsrunde

1. Dommerne bedømmer alle innledende bidrag og lagrer vurderingene.
2. Arrangøren kontrollerer fullstendige vurderinger og lukker alle innledende runder.
3. Arrangøren vurderer systemets forslag til videreføring. Ved poenglikhet på grensen velger arrangøren manuelt hvem som går videre, etter konkurransens regler.
4. Arrangøren oppretter kategorifinale(r) med de valgte bidragene. Samlet finale kan først opprettes etter at kategorifinalene er bedømt og lukket.

### Finale og avslutning

1. Dommerne bedømmer alle bidrag i kategorifinalene med egen konto og lagrer vurderingene.
2. Arrangøren kontrollerer at alle panelvurderinger er levert og lukker alle kategorifinaler.
3. Arrangøren forhåndsviser og publiserer resultater mens konkurransen fortsatt er i bedømming.
4. Arrangøren setter konkurransen til **Avsluttet**. Publisering og statusendring er separate handlinger.

## 6. Konkurranse C: flere innledende flights, kategorifinaler og samlet finale

### Oppsett

1. Arrangøren oppretter konkurransen med fasene **Innledende**, **Kategorifinale** (én runde per kategori) og **Samlet finale**.
2. Angi videreføringsantall fra innledende per kategori og fra kategorifinale til samlet finale.
3. Opprett dømmesteder og dommerpaneler. Fordel dommere slik at det finnes et gyldig panel for hver flight/finale.
4. Arrangøren oppretter flere innledende flights. Hver flight knyttes til riktig dømmested/kategori og får et tydelig navn.
5. Fordel alle bidrag mellom flightene. Kontroller at hvert bidrag er med nøyaktig én gang i innledende runde.
6. Sett konkurransen til **Bedømming**.

### Innledende flights

1. Dommerne åpner hver sin tildelte flight, bedømmer alle bidrag og lagrer vurderinger.
2. Arrangøren kontrollerer hver flight for manglende poeng og lukker alle innledende flights.
3. Arrangøren går gjennom forslag til videreføring for hver kategori. Avgjør eventuelle poenglikheter manuelt etter konkurransereglene.

### Finale per stil/kategori

1. Arrangøren oppretter én kategorifinale for hver kategori som skal ha finale. Kategori eierskap følger valgt typedefinisjonsutgave; det er ikke nødvendigvis én finale per enkeltstil.
2. I hver kategorifinale velges bidrag fra den aktuelle kategorien som deltok i innledende fase. UI-et foreslår videreføring ut fra antall og poeng, og arrangøren avgjør eventuelle poenglikheter.
3. Dommerne bedømmer alle bidrag i hver kategorifinale og lagrer vurderingene.
4. Arrangøren kontrollerer og lukker alle kategorifinalene.
5. Arrangøren velger bidrag videre til samlet finale, med manuell avgjørelse ved poenglikhet.

### Samlet finale og avslutning

1. Arrangøren oppretter samlet finale og velger finalister fra kategorifinalene.
2. Dommerne bedømmer alle finalister og lagrer vurderingene.
3. Arrangøren kontrollerer at alle vurderinger er komplette og lukker samlet finale.
4. Arrangøren forhåndsviser og publiserer resultatene mens konkurransen fortsatt er i **Bedømming**.
5. Arrangøren setter konkurransen til **Avsluttet**.

## Manuelle kontrollpunkter før avslutning

- Alle bryggerbidrag har riktig stil og obligatoriske opplysninger.
- Alle bidrag er plassert i en innledende flight.
- Dommerne har aktiv tilgang, og ingen bedømmer sitt eget bidrag.
- Alle dommere har levert alle tildelte vurderinger før en runde lukkes.
- Alle rundene i en fase er lukket før neste fase opprettes.
- Arrangøren har tatt og dokumentert avgjørelser ved poenglikhet/videreføring.
- Resultatene er forhåndsvist og publisert før status settes til avsluttet.

Hvis UI-et ikke tillater neste handling, stopp og rett opp manglende tilgang, flightfordeling eller vurderinger. Ikke bruk en annen persons konto for å omgå sperren.
