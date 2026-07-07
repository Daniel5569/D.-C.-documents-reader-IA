# D. C. documents reader IA

Piccolo SaaS per caricare un documento e ottenere una descrizione piu un riassunto breve generato con IA.

## Avvio

1. Apri il file `.env`.
2. Sostituisci `Incollare_la-tua-chiave` con la tua API key OpenAI.
3. Avvia il progetto:

```bash
npm start
```

4. Vai su `http://localhost:3000`.

## File supportati

PDF, DOCX, TXT, MD e RTF fino a 20 MB.

## Nota per GitHub

Nel repository lascia il placeholder `Incollare_la-tua-chiave`. Non pubblicare una chiave reale su GitHub: per un deploy usa le variabili ambiente del servizio hosting.

## Struttura

- `server.js`: server Node e chiamata all'IA.
- `public/`: interfaccia del sito.
- `docs/design-concept.png`: riferimento grafico usato per il layout.
