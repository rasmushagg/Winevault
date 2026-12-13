# WineVault – etapp 2

Här är filerna som läggs i GitHub-repot `winevault`. Appen loggar in mot Supabase och delar data inom hushållet.

## Vad som finns här

| Fil | Vad den gör |
|---|---|
| `index.html` | Själva appen |
| `config.js` | Supabase-adressen och den publika nyckeln |
| `manifest.json`, `sw.js`, `icons/` | Gör att appen kan läggas på hemskärmen och fungerar utan uppkoppling |
| `vendor/` | Supabase-biblioteket |
| `supabase/schema.sql` | Databasen. Körs en gång i Supabase SQL Editor |
| `supabase/functions/admin-users/index.ts` | Funktionen som skapar användare åt dig som admin |

## Steg för steg

1. **Nyckeln** är redan inlagd i `config.js`. Lägg aldrig in secret key, service_role key eller databaslösenordet där.
2. **Databasen.** Supabase › SQL Editor › New query. Klistra in hela `supabase/schema.sql` och tryck Run. Det går att köra flera gånger.
3. **Ditt konto.** Supabase › Authentication › Users › Add user › Create new user.
   - E-post: `rasmus@winevault.app`
   - Ett lösenord du väljer
   - Kryssa i Auto Confirm User
4. **Gör dig till admin.** Kör i SQL Editor:
   ```sql
   update public.profiles set is_app_admin = true, must_change_pw = false where username = 'rasmus';
   ```
5. **Funktionen för nya användare.** Supabase › Edge Functions › Deploy a new function › Via Editor. Döp den till `admin-users`, klistra in hela `supabase/functions/admin-users/index.ts` och tryck Deploy. Nycklarna som funktionen behöver finns redan i Supabase, du behöver inte lägga in något.
6. **Lägg upp appen.** GitHub › repot `winevault` › Add file › Upload files. Dra in innehållet i zippen (inte själva zip-filen) och tryck Commit changes.
7. **Slå på sidan.** Repot › Settings › Pages › Source: Deploy from a branch › Branch: `main`, mapp `/ (root)` › Save. Efter någon minut finns appen på `https://rasmushagg.github.io/winevault/`.
8. **Första inloggningen.** Logga in med användarnamnet `rasmus`. Gå till Inställningar › Hushåll och medlemmar › Nytt hushåll åt mig.
9. **Flytta över testdatan.** I testversionen: Inställningar › Exportera vinlistan › kopiera. I nya appen: Inställningar › Importera › klistra in. Bilder följer inte med och läggs in igen.
10. **Hemskärmen.** iPhone: öppna adressen i Safari › Dela › Lägg till på hemskärmen. Android: Chrome › meny › Installera app.

## Bjuda in någon

Inställningar › Hushåll och medlemmar › Ny användare. Appen visar användarnamn och startlösenord som du kan kopiera och skicka. Lägg sedan till personen i hushållet och välj roll:

- **Ägare** kan göra allt.
- **Medlem** kan lägga till, flytta och markera som avnjuten. Slå på "Får ändra layouten" om personen också ska få möblera om.
- **Läsare** kan bara titta.

## Uppdatera appen senare

Ladda upp nya filer på samma sätt (Add file › Upload files). Filer med samma namn ersätts. `config.js` behöver du bara ladda upp igen om den har ändrats.

## Etapp 3: skanning och Systembolaget

1. Ladda upp alla filer till GitHub som vanligt (nytt: `vendor/zxing-0.21.3.min.js` och `supabase/functions/systembolaget/`).
2. Supabase › Edge Functions › Deploy a new function › Via Editor.
   - Filen till vänster ska heta `index.ts`.
   - Klistra in hela `supabase/functions/systembolaget/index.ts`.
   - Function name: `systembolaget`. Tryck Deploy function.
3. Testa i appen: Inställningar › Testa Systembolaget. Skriv streckkoden från en flaska (alla siffror under strecken) och tryck Testa. Tryck Visa rådata om något ser konstigt ut, och skicka svaret till Claude.
4. Skanna: Lägg till › Skanna. Första gången frågar telefonen om appen får använda kameran: svara Tillåt.

## Säkerhetskopior (3.9.0)

Kör en gång i Supabase → SQL Editor: blocket "Säkerhetskopior i molnet" längst ner i `supabase/schema.sql` (tabellen `backups`).

- **Telefonen** sparar en kopia per dag i 14 dagar och sedan en per vecka i 4 veckor. Den gör det bara när något har ändrats. Egna etikettfoton sparas som små bilder.
- **Molnet** sparar en kopia per hushåll och dag i 30 dagar. Äldre kopior tas bort automatiskt.
- **Inställningar → Säkerhetskopior** visar kopiorna och har knapparna Spara en kopia nu, Ladda ner som fil (med etikettfoton i full storlek) och Läs in fil.
- **Bara hushållets ägare kan återställa.** Innan något återställs sparas det nuvarande innehållet som "Före återställning".
- **Kommer du inte in i appen?** Tryck på "Säkerhetskopior i telefonen" på inloggningssidan och ladda ner kopian som fil.

## Håll Supabase vaket

Lägg filen `.github/workflows/keepalive.yml` i repot och kör blocket "keepalive" i `schema.sql`. GitHub pingar då databasen var tredje dag.
