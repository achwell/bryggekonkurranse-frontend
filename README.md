# Bryggerkonkurranse – frontend

TypeScript, React, Vite, Tailwind CSS, SCSS og Redux Toolkit med RTK Query. API og språkkataloger kommer fra [backendrepoet](https://github.com/achwell/bryggekonkurranse-backend).

## Lokal oppstart

Bruk Node.js 26 eller nyere, og sjekk ut repoene side om side som `frontend/` og `backend/`. Start backenden på port 8080 etter [oppsettet i backendrepoet](https://github.com/achwell/bryggekonkurranse-backend#lokal-oppstart). Kjør så fra frontendrepoet.

```sh
npm ci
npm run generate:api
npm run dev
```

Åpne [localhost:5173](http://localhost:5173) og velg **Opprett en konto** for å registrere en lokal bruker. Vite videresender API-kall og [Swagger UI](http://localhost:5173/swagger-ui.html) til backend på port 8080.

Se [menneskelig kjøreplan for konkurranser](docs-menneskelig-kjoreplan-konkurranse.md) for registrering av organisasjon og brukere, tilgangsoppsett og gjennomføring av konkurranser.

API-adressen velges fra domenet i nettleseren: lokal utvikling bruker Vite-proxyen til backend på port 8080, test bruker `https://test.bryggerkonkurranse.no:9090`, og produksjon bruker `https://bryggerkonkurranse.no:8080`. Bygg frontend én gang med `npm run build` og bruk samme `dist/`-artefakt i begge miljøene. Test og produksjon bruker cross-origin cookies; backendens CORS-oppsett tillater bare frontend-originen for det aktive miljøet.

## Apache-produksjonsserver

`public/.htaccess` kopieres til `dist/.htaccess` ved bygging. Apache må ha `mod_rewrite` aktivert og tillate `AllowOverride FileInfo` for frontendens document root. Regelen beholder HTTP-status 401, 403 og 404 på de tilsvarende sidene, returnerer 404 for ukjente React-ruter, og sender gyldige React-ruter til `index.html` med status 200. URL-fragmenter som `#all-competitions` håndteres i nettleseren og krever ingen egen Apache-regel.

## OpenAPI og TypeScript-klient

Frontendbygget bruker den lokalt genererte TypeScript-klienten under `frontend/src/api/generated/` og trenger språkfilene fra backend. Ingen backendserver trenger å kjøre under byggingen når du har eksportert OpenAPI på forhånd. Generer klienten på nytt når API-et endres. Fra frontendkatalogen kan du bruke `OPENAPI_FILE=/absolutt/sti/til/openapi.json npm run generate:api` med en eksportert spesifikasjon. Generatoren lager også Zod-skjemaer i `frontend/src/api/generated/zod.gen.ts`. Alternativt kan du bruke `npm run generate:api` mot en kjørende backend; den leser `http://127.0.0.1:8080/v3/api-docs` som standard, og `OPENAPI_URL` kan brukes for en annen adresse.

## Frontendstruktur

Importaliaset `@/` peker på `src/`. Bruk det for importer på tvers av mapper, for eksempel `@/api/client`. Oxlint håndhever aliaset for importer på tvers av mapper. Filer i samme mappe kan importeres med `./`.

- `backend/src/main/resources/i18n/` inneholder JSON-språkkataloger for britisk engelsk og norsk, gruppert etter bruksområde. Tekstnøkler må være unike på tvers av gruppene. Backenden pakker katalogene i applikasjonen og serverer dem uten innlogging på `GET /api/v1/messages/nb` og `GET /api/v1/messages/en`. Språkvarianter som `nb-NO`, `no`, `en-GB` og `en_US` støttes; ukjente eller ugyldige språk bruker `nb`. Frontend henter valgt katalog før appen starter, og viser en feilmelding med mulighet til å prøve igjen hvis den ikke kan lastes eller er inkompatibel. Frontendtestene leser de samme JSON-filene direkte. `manifest.ts` genereres fra katalogene og inneholder nøkler og variabelnavn for typekontroll og validering. `npm run build` genererer manifestet automatisk før typekontrollen. Du kan også oppdatere manifestet separat med `npm run generate:messages`. Kontroller samsvar med `npm run test:catalog`. Hvis backend ligger et annet sted enn ved siden av frontend, sett `CATALOG_DIR` til katalogen med JSON-filene. Bruk `t('key')`, og oppgi variabler som `t('pageOf', { page, total })`. Legg til samme nøkkel og variabler i begge katalogene. Språkvalget gjøres med flagg, lagres i nettleseren, og siden lastes på nytt når språket endres. API-kall sender språkvalget via `Accept-Language`; norsk brukes når ingen støttede språk er valgt. Passordtilbakestillingsmeldinger sendes på valgt språk. Datovelgere, datoer og klokkeslett følger valgt språk; datoer uten klokkeslett beholder kalenderdatoen, mens tidspunkter vises i brukerens lokale tidssone. Innhold fra brukere og API oversettes ikke automatisk.
- Backendens egendefinerte feilmeldinger bruker samme katalog og språkvalg. Frontendens eksisterende feilhåndtering viser fortsatt sine egne oversatte meldinger ut fra HTTP-status.
- `src/app/` inneholder appskallet, ruteoppsettet med `createBrowserRouter` i `router.tsx` og Redux-oppsettet.
- `src/features/` samler innlogging i `auth/`, kontosiden og bildevalg i `account/` og profilskjemaet i `profile/`.
- `src/api/` inneholder API-klienten med sesjons- og CSRF-håndtering og den genererte OpenAPI-klienten under `generated/`.
- `src/types/` samler frontendens domene- og API-typer. Importer typer fra `@/types`; API-typene eksporteres derfra fra den genererte klienten. Komponent-props og interne hjelpetyper ligger ved koden som bruker dem.
- `src/shared/` inneholder gjenbrukbare skjemafelt, og `src/styles/` inneholder globale stiler.

## Sider

| URL                     | Side                                    |
| ----------------------- | --------------------------------------- |
| `/`                     | Videresender til innlogging             |
| `/innlogging`           | Logg inn                                |
| `/glemt-passord`        | Be om tilbakestilling av passord        |
| `/tilbakestill-passord` | Sett nytt passord med lenke             |
| `/registrering`         | Opprett konto                           |
| `/min-konto`            | Min konto                               |
| `/typedefinisjoner`     | Samlinger, versjoner og stiler          |
| `/konkurranser`         | Konkurranser og valgte typedefinisjoner |
| `/brukeradministrasjon` | Administrer brukere (ADMIN)             |

Hovedmenyen vises på alle sider med Logg inn og Opprett konto for gjester, og Min konto og Logg ut for innloggede. Brukeradministrasjon vises for administratorer.

## Bygg, tester og drift

React Compiler er aktivert i Vite via `reactCompilerPreset()`. Frontendtestene kjøres med Vitest og bruker happy-dom som standard. Noen tester bruker Node-miljøet eksplisitt. Kjør fra frontendrepoet.

```sh
npm run lint
npm test
npm run test:i18n
npm run test:judging
npm run test:catalog
npm run build
```

Bruk `npm run format` for å formatere og `npm run format:check` for å sjekke formateringen. Oxfmt og Oxlint hopper over den genererte OpenAPI-klienten. [Bryggetest-testen og felles CI-oppsett er beskrevet i backendrepoet](https://github.com/achwell/bryggekonkurranse-backend#ende-til-ende-test-for-bryggetest).

Server samme `dist/` over HTTPS på test- eller produksjonsdomenet og videresend `/api/*` til backend på samme domene. Videresend også `/swagger-ui.html`, `/swagger-ui/*`, `/v3/api-docs`, `/v3/api-docs/*` og `/v3/api-docs.yaml` for Swagger. Server `index.html` for frontend-rutene slik at direktebesøk og oppdatering fungerer.

Når frontend krever nye tekstnøkler eller variabler, må backend med de oppdaterte katalogene deployeres først. Frontend viser en feilmelding dersom katalogen mangler nødvendige nøkler eller variabler.

## Playwright-integrasjonstest for konkurranseløpet

Den komplette Playwright-integrasjonstesten starter fra førstegangsregistrering og oppretter organisasjon, kontoer, bidrag og tre konkurranser. Den sender inn vurderinger med separate dommerkontoer og kontrollerer publisering og avslutning. Backend-testen starter en isolert MariaDB og Spring-app; testen bruker det dynamiske API-endepunktet.

Fra felles overkatalog med `backend/` og `frontend/`, installer frontendavhengighetene og kjør bare Playwright-livsløpstesten:

```sh
npm ci --prefix frontend
mvn -Duser.home=/private/tmp/brygge-e2e-home -f backend/pom.xml -Dtest='BryggetestEndToEndIT#Playwright*' test
```

Krever JDK 25, Maven og MariaDB-verktøyene `mariadb-install-db`, `mariadbd` og `mariadb`. Testen bruker Playwrights API-klient og trenger ikke Chromium. Se også [backendens E2E-testdokumentasjon](../backend/README.md#ende-til-ende-test-for-playwright-konkurranseløpet).
