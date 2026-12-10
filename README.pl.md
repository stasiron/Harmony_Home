<div align="center">

<img src="public/icons/icon-192.png" alt="HomeHarmony" width="88" height="88" />

# HomeHarmony

**Wspólne mieszkanie bez kłótni o zmywanie.**
Obowiązki, kalendarz, rachunki, kuchnia i ogłoszenia dla wszystkich domowników w jednej aplikacji.

[![Wersja demo](https://img.shields.io/badge/demo-harmony--home-f5a524?style=for-the-badge&logo=vercel&logoColor=white)](https://harmony-home-three.vercel.app)

![React](https://img.shields.io/badge/React_19-20232a?style=flat-square&logo=react&logoColor=61dafb)
![TanStack Start](https://img.shields.io/badge/TanStack_Start-1a1a1a?style=flat-square&logo=reactquery&logoColor=ff4154)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_4-0b1120?style=flat-square&logo=tailwindcss&logoColor=38bdf8)
![Firebase](https://img.shields.io/badge/Firebase-1a1a1a?style=flat-square&logo=firebase&logoColor=ffca28)
![Vercel](https://img.shields.io/badge/Vercel-000?style=flat-square&logo=vercel&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-5a0fc8?style=flat-square&logo=pwa&logoColor=white)
![Testy](https://img.shields.io/badge/testy-Vitest-2ea44f?style=flat-square&logo=vitest&logoColor=white)

*[English version](README.md)*

<br />

<img src="docs/screenshots/dashboard.png" alt="Ekran startowy HomeHarmony" width="100%" />

</div>

---

## O aplikacji

HomeHarmony to aplikacja dla ludzi, którzy dzielą mieszkanie: współlokatorów, par i rodzin. Wszyscy widzą, co jest do zrobienia, czyja jest kolej, kto ile zapłacił i czego brakuje w lodówce. Dzięki temu nie trzeba tego ustalać na grupowym czacie.

Działa w przeglądarce, na telefonie (instaluje się jako PWA) i na tablecie powieszonym w kuchni, który służy jako wspólny ekran domu. Jedno konto może należeć do kilku mieszkań. Nowe osoby dołączają przez kod albo QR.

## Najważniejsze funkcje

<table>
<tr>
<td width="50%" valign="top">

### 🧹 Obowiązki z planem mieszkania
Powtarzalne obowiązki z rotacją („teraz Anna, potem Kuba → Ola → Marek”). Termin liczy się od ostatniego wykonania, a statusy **pilne / warto zrobić / w normie** zmieniają się same. Obowiązki można przypiąć do stref, punktów i linii na rzucie mieszkania.

</td>
<td width="50%" valign="top">

<img src="docs/screenshots/chores.png" alt="Obowiązki i plan mieszkania" />

</td>
</tr>
<tr>
<td valign="top">

<img src="docs/screenshots/calendar.png" alt="Kalendarz domu" />

</td>
<td valign="top">

### 📅 Kalendarz domu
Widok 3 dni, 7 dni, 14 dni lub całego miesiąca. Łączy obowiązki, zapowiedzi gości, wyjazdy domowników i wydarzenia z Google Calendar. Przycisk **PANIC** przed wizytą gości pokazuje tylko to, co najważniejsze, w kolejności od najpilniejszego.

</td>
</tr>
<tr>
<td valign="top">

### 💸 Rachunki i rozliczenia
Czynsz, media i wspólne zakupy. Aplikacja liczy, kto zapłacił całość i ile reszta ma mu oddać. Wpłaty potwierdza osoba, która je otrzymała. Saldo pokazuje, ile każdy jest winien lub ile mu się należy.

</td>
<td valign="top">

<img src="docs/screenshots/bills.png" alt="Rachunki i saldo" />

</td>
</tr>
<tr>
<td valign="top">

<img src="docs/screenshots/stats.png" alt="Statystyki domowników" />

</td>
<td valign="top">

### 📊 Sprawiedliwy podział
Każde wykonanie ma wagę (czas × trudność). Statystyki pokazują punkty, minuty i „sprawiedliwą część” każdej osoby, z uwzględnieniem jej wyjazdów. Administrator decyduje, kto widzi statystyki.

</td>
</tr>
<tr>
<td valign="top">

### 🍳 Kuchnia
Lodówka z datami ważności, lista zakupów z cenami, zapasy i przepisy. Kupione produkty przenosi się jednym kliknięciem do lodówki. Każdy wpis może być prywatny albo wspólny.

</td>
<td valign="top">

<img src="docs/screenshots/kitchen.png" alt="Kuchnia: lodówka i zakupy" />

</td>
</tr>
<tr>
<td valign="top">

<img src="docs/screenshots/board.png" alt="Tablica ogłoszeń i regulamin" />

</td>
<td valign="top">

### 📌 Ogłoszenia i regulamin
Tablica ogłoszeń z przypinaniem i datą ważności, regulamin mieszkania oraz kontakt do właściciela lub administracji, żeby każdy mógł szybko zgłosić usterkę.

</td>
</tr>
</table>

### I więcej

- **TODO**: sprawy dla domu, dla konkretnej osoby albo prywatne, w folderach („Usterki”).
- **Poradnik**: instrukcje do sprzętów, przepisy i ściągawka z prania.
- **Pogoda**: prognoza godzinowa na 3 dni dla miejscowości mieszkania.
- **Powiadomienia push**: przypomnienia o obowiązkach i zapowiedzianych gościach.
- **Role**: administrator, domownik, gość (tylko podgląd) i urządzenie (wspólny tablet).
- **Presety**: rodzina, studenckie, para, jednoosobowe. Startowa lista obowiązków jest gotowa od razu.
- **Domownicy bez konta**: obowiązki przypisuje się po imieniu, a konto można podpiąć później.

## Na telefonie

<div align="center">
<img src="docs/screenshots/mobile.png" alt="HomeHarmony na telefonie" width="100%" />
</div>

## Pogoda dla mieszkania

<div align="center">
<img src="docs/screenshots/weather.png" alt="Prognoza pogody" width="100%" />
<br />
<sub>Wszystkie zrzuty ekranu pochodzą z lokalnego emulatora i pokazują dane demonstracyjne.</sub>
</div>

## Technologie

| Warstwa | Technologia |
| --- | --- |
| Interfejs | React 19, TanStack Router (routing plikowy), Tailwind CSS 4, shadcn/ui (Radix), Recharts |
| Full‑stack | TanStack Start (SSR) + Nitro: API, cron przypomnień, OAuth Google |
| Dane i logowanie | Firebase Auth (Google) + Firestore z synchronizacją na żywo |
| Bezpieczeństwo | Reguły Firestore z rolami, limitami częstotliwości i walidacją pól, App Check (reCAPTCHA v3) |
| Powiadomienia | Web Push (VAPID) + Service Worker |
| Testy | Vitest (logika domenowa) + `@firebase/rules-unit-testing` (reguły na emulatorze) |
| Hosting | Vercel (preset Nitro, Vercel Cron) |

## Uruchomienie lokalne

**Wymagania:** Node.js ≥ 20, Firebase CLI. Do emulatora potrzebna jest Java 21.

```bash
git clone https://github.com/stasiron/Harmony_Home.git
cd Harmony_Home
npm install
cp .env.example .env.local   # uzupełnij konfigurację Firebase
```

### Z lokalnym emulatorem (zalecane do pracy)

Nie dotyka produkcyjnej bazy. Konta i dane istnieją tylko w emulatorze.

```bash
npm run emulators      # Auth + Firestore, UI emulatora: http://localhost:4000
npm run dev:emulator   # aplikacja: http://localhost:3000
```

### Z prawdziwym projektem Firebase

```bash
npm run dev
```

W Firebase Console włącz logowanie przez Google i dodaj `localhost` do autoryzowanych domen. Opcjonalne zmienne (Google OAuth do kalendarza, App Check, KV, iCal) są opisane w [`.env.example`](.env.example).

## Skrypty

| Polecenie | Opis |
| --- | --- |
| `npm run dev` | Serwer deweloperski |
| `npm run dev:emulator` | Serwer deweloperski podłączony do emulatora Firebase |
| `npm run emulators` | Emulator Auth + Firestore |
| `npm test` | Testy jednostkowe (Vitest) |
| `npm run test:rules` | Testy reguł bezpieczeństwa Firestore na emulatorze |
| `npm run lint` | ESLint |
| `npm run build` | Build produkcyjny (Vercel) |

## Struktura projektu

```
├── src/
│   ├── routes/        # strony (routing plikowy TanStack)
│   ├── components/    # UI pogrupowane według modułów: chores, bills, kitchen, calendar…
│   ├── lib/           # logika domenowa, synchronizacja z Firestore, kalendarz, powiadomienia
│   ├── context/       # stan aplikacji, logowanie, aktywne mieszkanie
│   ├── config/        # presety, role, wagi obowiązków, flagi funkcji
│   └── server/        # trasy API (OAuth, cron, health)
├── content/           # dane startowe (obowiązki, strefy, plan mieszkania)
├── tests/             # testy reguł Firestore
├── firestore.rules    # reguły bezpieczeństwa
└── docs/              # dokumentacja i zrzuty ekranu
```

## Dokumentacja

- [Jak działa aplikacja](docs/DZIALANIE.md): obowiązki, zadania, statusy, tryb gości, PANIC
- [Struktura i technologie](docs/STRUKTURA-I-TECHNOLOGIE.md)
- [Kalendarz](docs/KALENDARZ.md): Google Calendar, iCal, synchronizacja
- [Roadmapa](docs/ROADMAP.md)
- [Lista funkcji](docs/LISTA-FUNKCJI.md)

## Licencja

© 2026 Stanislaw Zelasko. Wszelkie prawa zastrzeżone. Kod jest publiczny do wglądu. Przed ponownym użyciem skontaktuj się z autorem.

---

<div align="center">
<sub>Zbudowane przez <a href="https://github.com/stasiron">@stasiron</a></sub>
</div>
