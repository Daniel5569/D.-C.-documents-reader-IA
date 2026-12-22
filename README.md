# D. C. documents reader IA

Piccola pagina web da usare sul proprio computer: carichi un documento e un modello OpenAI ne scrive una descrizione e un riassunto breve.

Il documento viene inviato a OpenAI. Non ci sono accessi con password, ne archivio, ne test automatici: non va messa online cosi com'e. Il riassunto puo contenere errori e va riletto.

## Avvio

1. Copia `.env.example` in un file nuovo chiamato `.env`.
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
