# PlayPort

PlayPort – Electron darbalaukio programa žaidimų bibliotekai tvarkyti. Ji
naudoja atskirą REST API ir SQLite duomenų bazę.

## Žaidimų bibliotekos modulis

Pagrindinis modulis užkrauna prisijungusio naudotojo biblioteką, rodo žaidimų
sąrašą ir leidžia žaidimus pridėti, importuoti, filtruoti, paleisti arba
pašalinti. „Quick Scan“ tikrina žinomas platformų vietas ir Windows registrą.
„Full Scan“ papildomai ieško platformų bibliotekų nestandartiniuose aplankuose.

## Funkcijos

- Rankinis žaidimų pridėjimas ir importavimas iš aptiktų platformų.
- Greitoji ir išsami žaidimų paieška, nuskaitymo atšaukimas.
- Bibliotekos paieška ir filtravimas pagal platformą.
- Žaidimų paleidimas pagal išsaugotą platformos informaciją.
- Kiekvieno kliento žaidimų limito peržiūra ir administratoriaus valdymas.
- JWT autentifikacija ir atskira kiekvieno kliento biblioteka.

## Technologijos

- Electron 45, React 19 ir TypeScript 7.
- Node.js ir Express 5.
- SQLite su `better-sqlite3`.
- JWT ir `bcryptjs`.

## Rolės ir duomenų izoliavimas

- **Admin** – vienas sistemos administratorius. Gali matyti klientų sąrašą ir
  keisti kiekvieno kliento žaidimų limitą.
- **Member** – tvarko savo kliento žaidimų biblioteką ir gali peržiūrėti, bet
  negali keisti kliento nustatymų.

Žaidimų API kliento ID nustato pagal autentifikuotą naudotoją. Todėl admin
teisė keisti klientų limitus nesuteikia prieigos prie kitų klientų žaidimų.

## Aplinkos paruošimas ir testinės paskyros

Nukopijuokite `.env.example` į `.env` ir faile nustatykite bent 32 simbolių
`TOKEN_SECRET`. Testinėms paskyroms įrašykite `SEED_DEMO=true` ir slaptažodžius
į šiuos kintamuosius:

| Naudotojas | Slaptažodžio kintamasis | Klientas |
|---|---|---|
| `admin` | `ADMIN_PASSWORD` | Client 1 |
| `user1` | `USER1_PASSWORD` | Client 1 |
| `user2` | `USER2_PASSWORD` | Client 2 |
| `user3` | `USER3_PASSWORD` | Client 3 |

Slaptažodžių reikšmių į README ar kodą nedėkite. Seederis sukuria trūkstamas
paskyras, bet nekeičia jau esančių paskyrų slaptažodžių. Darbalaukio programa
pagal nutylėjimą jungiasi prie `http://localhost:3000`; adresą galima pakeisti
kintamuoju `PLAYPORT_API_URL`.

## Paleidimas

### Docker

Nustatę aplinkos kintamuosius `.env` faile, paleiskite API:

```bash
docker compose up --build
```

Duomenys saugomi `playport_data` Docker volume. Įprastas paleidimas ar
konteinerio atkūrimas šio volume nepašalina. Duomenims ištrinti reikalinga
atskira destruktyvi komanda, todėl `docker compose down -v` nenaudokite.

### Electron programa

Įdiekite priklausomybes:

```bash
npm ci
```

Paleiskite API viename terminale:

```bash
npm run server
```

Kitame terminale paleiskite programą:

```bash
npm start
```

`npm start` prieš paleisdamas Electron automatiškai atlieka build.

## Testai ir kokybės patikra

Testus, build ir lint paleiskite:

```bash
npm test
npm run build
npm run lint
```

Galutinė patikra: **58 iš 58** automatinių testų sėkmingi; build sėkmingas;
lint – **0 klaidų ir 0 įspėjimų**. Docker paleidimas ir duomenų išlikimas
patikrinti.

Pakartojamus API ir Electron/React našumo bandymus paleiskite:

```bash
npm run benchmark
```

Faktiniai bibliotekos užkrovimo vidurkiai:

| Žaidimų skaičius | Vidutinis laikas |
|---:|---:|
| 100 | 16,87 ms |
| 300 | 29,01 ms |
| 500 | 55,66 ms |

500 žaidimų bibliotekos maksimalus užfiksuotas užkrovimo laikas – **91,20 ms**.
I etape nustatytas kriterijus – mažiau nei 1000 ms – pasiektas.

## III etapo architektūra

[PlayPort_III_etapas_Architekturos_dokumentas.pdf](./PlayPort_III_etapas_Architekturos_dokumentas.pdf)
