<p align="center">
  <img src="docs/banner.svg" alt="EngBrain — il knowledge graph della tua azienda" width="100%" />
</p>

<p align="center">
  <b>Trasforma le conversazioni di Microsoft Teams in un grafo della conoscenza esplorabile in 2D e 3D,<br/>
  interrogabile in linguaggio naturale e alimentato da un LLM locale o self-hosted.</b>
</p>

<p align="center">
  <img src="docs/screenshots/06-3d-selected.png" alt="Vista 3D con il progetto Atlas selezionato" width="100%" />
</p>

---

## Indice

- [Cos'è EngBrain](#cosè-engbrain)
- [Funzionalità](#funzionalità)
- [Requisiti](#requisiti)
- [Installazione e avvio](#installazione-e-avvio)
- [Guida passo passo](#guida-passo-passo)
  - [1. Collega il tuo LLM](#1-collega-il-tuo-llm)
  - [2. Importa la conoscenza](#2-importa-la-conoscenza)
  - [3. Esplora il grafo in 3D](#3-esplora-il-grafo-in-3d)
  - [4. Esplora il grafo in 2D](#4-esplora-il-grafo-in-2d)
  - [5. Cerca con la palette comandi](#5-cerca-con-la-palette-comandi)
  - [6. Leggi i dettagli di un'entità](#6-leggi-i-dettagli-di-unentità)
  - [7. Chiedi al grafo](#7-chiedi-al-grafo)
  - [8. Tema chiaro/scuro e lingue](#8-tema-chiaroscuro-e-lingue)
  - [9. Correggi e ripulisci il grafo](#9-correggi-e-ripulisci-il-grafo)
  - [10. Trova collegamenti e metti a fuoco](#10-trova-collegamenti-e-metti-a-fuoco)
  - [11. Ricerca semantica](#11-ricerca-semantica)
  - [12. Backup, ripristino ed export](#12-backup-ripristino-ed-export)
- [Collegare Microsoft Teams](#collegare-microsoft-teams)
- [Accesso e ruoli (Microsoft Entra ID)](#accesso-e-ruoli-microsoft-entra-id)
- [Formati di importazione](#formati-di-importazione)
- [Come funziona](#come-funziona)
- [Configurazione avanzata](#configurazione-avanzata)
- [API REST](#api-rest)
- [Struttura del progetto](#struttura-del-progetto)
- [Privacy e sicurezza](#privacy-e-sicurezza)
- [Sviluppo e test](#sviluppo-e-test)
- [Risoluzione dei problemi](#risoluzione-dei-problemi)
- [Limiti attuali e roadmap](#limiti-attuali-e-roadmap)

---

## Cos'è EngBrain

La conoscenza di un'azienda è dispersa in migliaia di messaggi su Teams: chi lavora su cosa, quali tecnologie usiamo, quali decisioni sono state prese e perché, chi è il referente di un cliente.

EngBrain legge quelle conversazioni e, con un modello linguistico **che gira sulla tua infrastruttura**, estrae:

- le **entità**: persone, progetti, clienti, organizzazioni, prodotti, tecnologie, team, canali, argomenti, decisioni e documenti;
- le **relazioni** tra di esse: _lavora su_, _usa_, _responsabile di_, _cliente di_, _sostituisce_…
- le **fonti**: ogni nodo e ogni relazione rimandano ai thread originali da cui sono stati ricavati.

Il risultato è un grafo navigabile e interrogabile, in cui ogni informazione è tracciabile fino al messaggio da cui proviene.

## Funzionalità

| | |
|---|---|
| 🌌 **Grafo 3D** | Sfere luminose con effetto bloom, campo stellare, camera che vola sul nodo selezionato, rotazione automatica, particelle animate lungo le relazioni |
| 🗺️ **Grafo 2D** | Vista ad alta leggibilità con aloni, archi curvi, anello pulsante sul nodo selezionato ed etichette sempre leggibili |
| 🔎 **Palette comandi** | `Ctrl+K` / `⌘K` (oppure `/`) per trovare qualsiasi entità e volarci sopra |
| 🧾 **Scheda entità** | Descrizioni, alias, relazioni cliccabili e fonti originali con link a Teams |
| 💬 **Chiedi al grafo** | Domande in linguaggio naturale; le entità citate nella risposta si evidenziano nel grafo |
| 🧠 **LLM a tua scelta** | Ollama, LM Studio, llama.cpp, vLLM o qualsiasi server compatibile OpenAI, anche remoto e con API key |
| 📥 **Importazione** | Dati di esempio, file JSON/TXT/Markdown (anche trascinandoli) e Microsoft Teams via Graph API |
| 🔄 **Aggiornamenti incrementali** | I thread nuovi vengono elaborati, quelli con nuove risposte rielaborati, quelli invariati saltati |
| ✏️ **Correzione del grafo** | Rinomina, cambio di tipo, unione di duplicati ed eliminazione di entità; le correzioni sopravvivono alle importazioni successive |
| 🧭 **Collegamento** | Il percorso più breve tra due entità, evidenziato nel grafo e spiegato passo per passo |
| 🎯 **Focus** | Mostra solo il vicinato di un'entità, a 1, 2 o 3 salti |
| 🧠 **Ricerca semantica** | Embeddings opzionali (es. `nomic-embed-text`) per trovare le entità per significato |
| 💾 **Backup ed export** | Backup e ripristino JSON, export GraphML per Gephi, yEd, Cytoscape e Neo4j |
| 🌗 **Tema chiaro / scuro** | Segue il sistema operativo oppure si sceglie manualmente |
| 🌍 **Multilingua (i18n)** | Italiano, English, Español, Français, Deutsch |
| 📱 **Responsive** | Utilizzabile anche su schermi piccoli |

## Requisiti

- **Node.js 22.9+** (testato con Node 23)
- **Neo4j 5.26+ con APOC**: il modo più semplice è **Docker** con il `docker-compose.yml` incluso
- Un **LLM** raggiungibile via HTTP. La strada più semplice è [Ollama](https://ollama.com) sul tuo PC.
- Browser moderno (Edge, Chrome, Firefox, Safari) con WebGL per la vista 3D
- _Facoltativo:_ accesso a Microsoft Graph per leggere Teams (vedi [Collegare Microsoft Teams](#collegare-microsoft-teams))

## Installazione e avvio

```bash
npm install
cp .env.example .env   # imposta almeno NEO4J_PASSWORD (e i segreti, se servono)
npm run db:up          # avvia Neo4j in Docker e attende che sia pronto
npm run dev
```

Apri **http://localhost:5173**. Il backend gira sulla porta `3001`; Vite fa da proxy per le chiamate `/api`. Il browser di Neo4j è su **http://localhost:7474** (utente `neo4j`, password da `.env`). All'avvio il server attende Neo4j fino a un minuto e crea da solo vincoli e indici.

### Demo senza LLM

Per vedere subito EngBrain al lavoro, senza installare un modello:

```bash
npm run db:seed            # carica i 12 thread di esempio con estrazioni già pronte
npm run db:seed -- --reset # come sopra, ma prima svuota il grafo
```

In pochi secondi il grafo contiene un'azienda fittizia: 3 team, 7 canali, 11 persone, progetti come _Progetto Atlas_ e _Digital Twin Idrotec_, clienti, tecnologie e decisioni (circa 74 entità e 114 relazioni). Puoi esplorarlo in 2D e 3D, cercare, aprire le schede con le fonti, correggere entità, trovare collegamenti (prova _Luca Ferri_ → _Roberto Villa_) e usare il focus. Le estrazioni sono in `server/sample/demo-extractions.js`, scritte a mano nello stesso formato prodotto dall'LLM. **Chiedi al grafo** e la ricerca semantica richiedono comunque un LLM configurato.

Il pulsante **Importa → Dati di esempio** dell'interfaccia carica gli stessi thread, ma li fa elaborare dal tuo LLM.

### Migrazione dalla versione su file

Arrivi da una versione che salvava i dati in `server/data/`? Esegui una volta `npm run migrate:json`: importa grafo, correzioni e impostazioni in Neo4j. I segreti presenti in `config.json` non vengono copiati: lo script ti indica quali spostare in `.env`.

Per l'uso "di produzione" (una sola porta, frontend già compilato):

```bash
npm run build
npm start            # → http://localhost:3001
```

> 💡 **Primo avvio con Ollama**
> ```bash
> # installa Ollama da https://ollama.com, poi:
> ollama pull qwen2.5:14b      # oppure qwen2.5:7b / llama3.1:8b su PC meno potenti
> ```

---

## Guida passo passo

### 1. Collega il tuo LLM

Al primo avvio la home ti guida in tre passi. Puoi aprire le impostazioni in qualsiasi momento cliccando il **chip del modello** in alto a destra: il pallino è verde se c'è un modello configurato, giallo se manca.

<p align="center"><img src="docs/screenshots/01-home-dark.png" alt="Home di EngBrain" width="100%" /></p>

Nella scheda **Modello**:

1. Scegli un **preset**: Ollama, LM Studio, llama.cpp, vLLM oppure **Server remoto** per un tuo server.
2. Controlla l'**URL base** e, se il server lo richiede, inserisci l'**API key**.
3. Premi **Carica modelli** e scegli il modello dall'elenco, oppure scrivine il nome.
4. Premi **Testa connessione**: deve comparire un messaggio verde con il tempo di risposta.
5. **Salva**.

<p align="center"><img src="docs/screenshots/02-settings.png" alt="Impostazioni LLM" width="100%" /></p>

| Preset | Protocollo | URL base predefinito |
|---|---|---|
| Ollama | Ollama (API nativa) | `http://localhost:11434` |
| LM Studio | Compatibile OpenAI | `http://localhost:1234/v1` |
| llama.cpp | Compatibile OpenAI | `http://localhost:8080/v1` |
| vLLM | Compatibile OpenAI | `http://localhost:8000/v1` |
| Server remoto | Compatibile OpenAI | `https://tuo-server/v1` (LocalAI, TGI, LiteLLM, gateway aziendali…) |

**Altre opzioni**

- **Temperatura**: per l'estrazione tienila bassa (0–0,2).
- **Timeout**: aumentalo con modelli grandi o hardware lento.
- **Forza output JSON**: chiede al server una risposta JSON valida. Disattivala se il server risponde con un errore.
- Scheda **Estrazione**:
  - **Caratteri massimi per blocco**: dimensione dei pezzi di testo inviati al modello.
  - **Richieste parallele**: alzala se il tuo server regge più richieste contemporanee.
  - **Lingua delle descrizioni**: lingua delle descrizioni generate per le entità.

**Quale modello scegliere?** Per un'estrazione affidabile servono modelli che seguono bene le istruzioni e producono JSON valido:

| Hardware | Modelli consigliati |
|---|---|
| Laptop senza GPU dedicata | `qwen2.5:7b`, `llama3.1:8b` (lento ma funziona) |
| GPU 12–16 GB | `qwen2.5:14b`, `mistral-nemo:12b` |
| Server GPU | `qwen2.5:32b`, `llama3.3:70b` via vLLM |

I modelli con ragionamento esplicito (DeepSeek-R1, Qwen3…) sono supportati: i blocchi `<think>` vengono rimossi automaticamente.

### 2. Importa la conoscenza

Clicca **Importa** in alto a destra e scegli la sorgente:

<p align="center"><img src="docs/screenshots/03-import.png" alt="Finestra di importazione" width="100%" /></p>

- **Esempio**: un export Teams fittizio di un'azienda di ingegneria (3 team, 7 canali, 12 thread). È il modo migliore per valutare il tuo modello prima di usare dati reali.
- **File**: trascina o seleziona file `.json`, `.txt` o `.md` (vedi [Formati di importazione](#formati-di-importazione)).
- **Teams**: scarica i thread direttamente da Microsoft Teams (vedi [Collegare Microsoft Teams](#collegare-microsoft-teams)).

L'elaborazione avviene in background. Un riquadro mostra l'avanzamento e il grafo si popola in tempo reale. Con **Mostra log** vedi il dettaglio di ogni documento (entità e relazioni estratte, tempi, eventuali errori); con **Annulla** interrompi l'importazione.

<p align="center"><img src="docs/screenshots/04-import-progress.png" alt="Importazione in corso" width="100%" /></p>

> L'importazione è **incrementale**: i documenti invariati vengono saltati, mentre i thread che hanno ricevuto nuove risposte vengono **rielaborati** e la loro vecchia estrazione viene sostituita. Puoi rilanciare un'importazione da Teams quando vuoi.

### 3. Esplora il grafo in 3D

La vista 3D è quella predefinita. Ogni colore corrisponde a un tipo di entità e la dimensione di una sfera cresce con il numero delle sue connessioni. Nel tema scuro i nodi brillano su un campo stellare e piccole particelle scorrono lungo le relazioni.

<p align="center"><img src="docs/screenshots/05-3d-dark.png" alt="Vista 3D del grafo" width="100%" /></p>

Clicca un nodo e la camera **vola** fino a lui. Il nodo e i suoi vicini si accendono, il resto si attenua, e le relazioni attive si illuminano con un flusso di particelle.

| Azione | Mouse / tastiera |
|---|---|
| Ruotare la vista | trascina con il tasto sinistro |
| Spostare la vista | trascina con il tasto destro |
| Zoom | rotella, oppure i pulsanti 🔍 in basso a sinistra |
| Selezionare un nodo | clic sul nodo |
| Deselezionare | clic sullo sfondo |
| Adatta alla vista | pulsante ⛶ |
| Rotazione automatica | pulsante ⟳ (solo 3D) |
| Mostrare/nascondere le etichette | pulsante **T** |

<p align="center"><img src="docs/screenshots/09-3d-light.png" alt="Vista 3D in tema chiaro" width="100%" /></p>

### 4. Esplora il grafo in 2D

Con l'interruttore **2D / 3D** in basso a sinistra passi alla vista piana, ideale per leggere con calma le relazioni attorno a un'entità. Il grafo si centra sempre nell'area libera fra i due pannelli laterali.

<p align="center"><img src="docs/screenshots/08-2d-dark.png" alt="Vista 2D con Marco Bianchi selezionato" width="100%" /></p>

Il **pannello di sinistra** contiene:
- i **tipi di entità**: clicca un tipo per nasconderlo o mostrarlo, oppure usa _Tutti_ / _Nessuno_;
- le **entità più connesse**, con una barra proporzionale al numero di relazioni; un clic le seleziona.

Il pannello si chiude con la freccia `‹` e si riapre dal pulsante sul bordo.

### 5. Cerca con la palette comandi

Premi **`Ctrl+K`** (`⌘K` su Mac), oppure **`/`**, oppure clicca la barra di ricerca in alto. La ricerca guarda nomi, alias e descrizioni e ignora maiuscole e accenti. Ti muovi con **↑ ↓**, apri con **Invio** e chiudi con **Esc**.

<p align="center"><img src="docs/screenshots/07-search.png" alt="Palette di ricerca" width="100%" /></p>

### 6. Leggi i dettagli di un'entità

Il pannello **Dettagli** a destra mostra, per l'entità selezionata:

- **tipo, nome e numero di connessioni**;
- una **barra di azioni**: ⌖ ricentra il grafo sull'entità, **Focus** e **Collegamento** (vedi [punto 10](#10-trova-collegamenti-e-metti-a-fuoco)) e il menu **⋯** per correggerla (vedi [punto 9](#9-correggi-e-ripulisci-il-grafo));
- **descrizioni**: quello che i vari thread dicono di lei, una frase per fonte;
- **alias**: altri nomi con cui compare nei messaggi;
- **relazioni**: tipo e direzione (→ uscente, ← entrante), con un clic si passa all'entità collegata; il badge `×N` indica in quanti thread compare la relazione;
- **fonti**: i thread originali, dal più recente; un clic mostra il testo completo, il link **Apri in Teams** e il comando **Rimuovi fonte**, che toglie dal grafo il documento e tutto ciò che ne è stato estratto.

### 7. Chiedi al grafo

Apri la scheda **Chiedi** (oppure l'icona ✨ in alto) e fai una domanda in linguaggio naturale. EngBrain:

1. trova nel grafo le entità pertinenti alla domanda, insieme ai loro vicini e ai thread più rilevanti;
2. passa questo contesto al tuo LLM, che risponde **solo** in base a quello;
3. **evidenzia nel grafo** le entità citate nella risposta e le elenca come chip cliccabili.

<p align="center"><img src="docs/screenshots/10-ask.png" alt="Chiedi al grafo" width="100%" /></p>

Il grafo inquadra automaticamente le entità evidenziate; con **Rimuovi evidenziazione** torni alla vista completa. La risposta arriva nella lingua della domanda. Se la [ricerca semantica](#11-ricerca-semantica) è attiva, sotto la risposta compare il badge _ricerca semantica_.

### 8. Tema chiaro/scuro e lingue

- **Tema**: icona ☀️/🌙 nella barra in alto → _Chiaro_, _Scuro_ o _Sistema_ (segue il sistema operativo).
- **Lingua**: icona 文A → Italiano, English, Español, Français, Deutsch. Al primo accesso viene usata la lingua del browser.

Entrambe le scelte, insieme a vista 2D/3D, etichette e pannelli, vengono ricordate dal browser.

<p align="center"><img src="docs/screenshots/11-languages.png" alt="Selezione lingua in tema chiaro" width="100%" /></p>

<p align="center"><img src="docs/screenshots/01-home-light.png" alt="Home in tema chiaro" width="49%" />
<img src="docs/screenshots/08-2d-light.png" alt="Vista 2D in tema chiaro" width="49%" /></p>

### 9. Correggi e ripulisci il grafo

Un LLM sbaglia: scrive lo stesso nome in modi diversi, assegna un tipo sbagliato, estrae concetti inutili. Dal menu **⋯** della scheda entità puoi:

| Azione | Effetto |
|---|---|
| **Rinomina** | Cambia il nome visualizzato; il vecchio nome resta tra gli alias |
| **Cambia tipo** | Fissa il tipo (Persona, Progetto, Tecnologia…) indipendentemente da quanto dice l'LLM |
| **Unisci con…** | Unisce l'entità in un'altra, ad esempio _"Marco"_ in _"Marco Bianchi"_: relazioni, fonti, descrizioni e alias vengono combinati |
| **Elimina** | Rimuove l'entità e le sue relazioni; verrà ignorata anche nelle importazioni future |

<p align="center"><img src="docs/screenshots/12-entity-actions.png" alt="Menu azioni dell'entità" width="49%" />
<img src="docs/screenshots/15-change-type.png" alt="Cambio di tipo" width="49%" /></p>

Le correzioni vengono salvate **separatamente** dalle estrazioni: se un thread viene rielaborato o arrivano nuove importazioni, rinomine, unioni ed eliminazioni restano valide. Le entità corrette mostrano il badge _modificata_.

### 10. Trova collegamenti e metti a fuoco

**Collegamento**: seleziona un'entità, premi **Collegamento** e scegli la destinazione. EngBrain trova il percorso più breve tra le due, lo evidenzia nel grafo e lo mostra passo per passo nel pannello, con il verso di ogni relazione. I legami di contenuto (_lavora su_, _usa_, _cliente di_…) hanno la precedenza su quelli strutturali (_attivo in_ un canale), così il percorso spiega davvero il rapporto tra le due entità.

<p align="center"><img src="docs/screenshots/13-path.png" alt="Collegamento tra Luca Ferri e Idrotec" width="100%" /></p>

**Focus**: premi **Focus** per vedere solo l'entità e il suo vicinato. Dalla pillola in alto scegli la profondità (1, 2 o 3 salti) o torni alla vista completa con **Mostra tutto**.

<p align="center"><img src="docs/screenshots/14-focus.png" alt="Modalità focus sul progetto Atlas" width="100%" /></p>

### 11. Ricerca semantica

Di base "Chiedi al grafo" trova le entità per parole chiave. Con la ricerca semantica le trova anche **per significato**: una domanda sul "deploy" può trovare _ArgoCD_ e _GitLab CI_ anche se la parola non compare nei loro nomi.

1. Scarica un modello di embedding sullo stesso server del modello, ad esempio `ollama pull nomic-embed-text`. Con server compatibili OpenAI va bene qualsiasi modello esposto su `/v1/embeddings`.
2. **Impostazioni → Estrazione → Ricerca semantica**: attiva l'opzione e indica il modello.
3. Premi **Ricostruisci indice**. Da quel momento l'indice si aggiorna da solo alla fine di ogni importazione, ricalcolando solo le entità cambiate.

<p align="center"><img src="docs/screenshots/17-semantic.png" alt="Impostazioni della ricerca semantica" width="100%" /></p>

Se il server di embedding non risponde, "Chiedi al grafo" continua a funzionare con le sole parole chiave.

### 12. Backup, ripristino ed export

Nella scheda **Impostazioni → Dati**:

- **Scarica backup**: un file JSON con documenti, estrazioni e correzioni manuali.
- **Ripristina backup**: sostituisce il grafo attuale con quello di un backup, anche di un'altra installazione. Sono accettati anche i file della versione precedente di EngBrain.
- **Esporta GraphML**: per analizzare il grafo in [Gephi](https://gephi.org), yEd, Cytoscape o Neo4j.
- **Svuota grafo**: cancella documenti, entità e correzioni (la configurazione resta).

<p align="center"><img src="docs/screenshots/16-settings-data.png" alt="Scheda Dati delle impostazioni" width="100%" /></p>

---

## Collegare Microsoft Teams

EngBrain legge i **messaggi dei canali** (ogni thread con le sue risposte) tramite Microsoft Graph. Ci sono due modalità.

### Opzione A: token delegato (prova veloce)

Legge solo i team di cui **tu** fai parte. È il modo più rapido per fare una prova sui dati reali.

1. Apri [Graph Explorer](https://developer.microsoft.com/graph/graph-explorer) e accedi con l'account aziendale.
2. Da **Modify permissions** dai il consenso a `Team.ReadBasic.All`, `Channel.ReadBasic.All` e `ChannelMessage.Read.All`.
   ⚠️ `ChannelMessage.Read.All` di solito richiede il **consenso di un amministratore** del tenant.
3. Esegui una richiesta qualsiasi (es. `GET https://graph.microsoft.com/v1.0/me/joinedTeams`), apri la scheda **Access token** e copia il token.
4. In EngBrain: **Importa → Teams**, incolla il token, imposta eventuali filtri e premi **Scarica da Teams ed elabora**.

Il token scade dopo circa un'ora. Se scade durante un'importazione, rilanciala con un token nuovo: i thread già elaborati verranno saltati.

### Opzione B: App Registration (tutto il tenant)

Serve per leggere **tutti i team** dell'organizzazione e per automatizzare le importazioni.

1. Nel portale Azure: **Microsoft Entra ID → App registrations → New registration**.
2. In **API permissions** aggiungi i permessi **Application** `Team.ReadBasic.All`, `Channel.ReadBasic.All` e `ChannelMessage.Read.All`, poi **Grant admin consent**.
3. In **Certificates & secrets** crea un **client secret**.
4. Metti il client secret in `.env` (`TEAMS_CLIENT_SECRET=…`) o nel tuo secret manager e riavvia il server.
5. In EngBrain: **Impostazioni → Microsoft Teams**, inserisci Tenant ID e Client ID, poi **Salva**. Il campo del secret mostra solo se la variabile è impostata.

> ⚠️ In modalità applicativa `ChannelMessage.Read.All` è una **[protected API](https://learn.microsoft.com/graph/teams-protected-apis)**: oltre al consenso dell'admin va richiesta l'abilitazione a Microsoft tramite il form dedicato.

### Filtri di importazione

| Campo | Significato |
|---|---|
| Filtra team | Nomi (anche parziali) separati da virgola; vuoto = tutti |
| Thread massimi per canale | Limita il volume, utile per una prima prova |
| Solo ultimi N giorni | Considera solo i thread modificati di recente (0 = tutti) |

---

## Accesso e ruoli (Microsoft Entra ID)

Di default (`AUTH_MODE=none`) non c'è login: chi apre l'app è un amministratore locale. Il server rifiuta di partire in questa modalità se `HOST` non è un indirizzo di loopback, quindi non si può esporre in rete per errore.

Per condividere EngBrain con i colleghi attiva il login aziendale con `AUTH_MODE=entra`. Il browser accede con MSAL (flusso Authorization Code con PKCE) e manda un access token a ogni chiamata; il server ne verifica firma (JWKS di Entra), emittente, audience, tenant e scadenza.

### Configurazione in Entra ID

1. **App registrations → New registration**, ad esempio _EngBrain_. Annota **Application (client) ID** e **Directory (tenant) ID**.
2. **Authentication → Add a platform → Single-page application**, con redirect URI l'indirizzo dell'app (es. `https://engbrain.azienda.it` e, per sviluppo, `http://localhost:5173`).
3. **Expose an API**: imposta l'Application ID URI (`api://<client-id>`) e aggiungi lo scope `access_as_user`.
4. **App roles**: crea i ruoli `EngBrain.Operator` e `EngBrain.Admin` (tipo _Users/Groups_). Facoltativo: `EngBrain.Reader`.
5. **Enterprise applications → EngBrain → Users and groups**: assegna i ruoli a utenti o gruppi.
6. In `.env`:

   ```bash
   AUTH_MODE=entra
   AUTH_TENANT_ID=<directory-id>
   AUTH_CLIENT_ID=<client-id>
   HOST=0.0.0.0
   ```

Se preferisci due registrazioni separate (API e SPA), metti quella della SPA in `AUTH_SPA_CLIENT_ID` e concedile il permesso delegato sullo scope dell'API.

### Ruoli

| Ruolo | App role | Può |
|---|---|---|
| **Lettore** | nessuno (o `AUTH_READER_ROLE`, se impostato) | Esplorare il grafo, cercare, fare domande, esportare GraphML |
| **Operatore** | `EngBrain.Operator` | Inoltre importare dati, correggere entità, rimuovere fonti, annullare importazioni, ricostruire l'indice semantico |
| **Amministratore** | `EngBrain.Admin` | Inoltre modificare le impostazioni, svuotare il grafo, scaricare e ripristinare backup, leggere l'audit |

Con `AUTH_READER_ROLE` impostato, chi non ha nessuno dei tre ruoli riceve 403: utile per limitare l'accesso a un gruppo invece che a tutto il tenant.

Ogni operazione che modifica dati (import, correzioni, impostazioni, ripristino…) viene registrata come `(:AuditEvent)` in Neo4j con utente, ruolo, metodo, percorso, esito e durata, e scritta anche sul log del server in JSON. Gli amministratori la consultano con `GET /api/v1/auth/audit`.

---

## Formati di importazione

**1. Export Teams** (lo stesso formato dei dati di esempio, `server/sample/teams-export.json`)

```json
{
  "teams": [{
    "name": "Engineering",
    "channels": [{
      "name": "Piattaforma",
      "messages": [{
        "id": "msg-1",
        "from": "Marco Bianchi",
        "date": "2026-09-08T08:45:00Z",
        "text": "Stanotte il cluster AKS ha avuto un problema…",
        "replies": [{ "from": "Luca Ferri", "date": "2026-09-08T09:10:00Z", "text": "Aggiungo un alert su Grafana…" }]
      }]
    }]
  }]
}
```

**2. Risposta grezza di Microsoft Graph**: il JSON restituito da `/teams/{id}/channels/{id}/messages?$expand=replies` (`{ "value": [ … ] }`). L'HTML dei messaggi viene convertito in testo e i messaggi di sistema vengono ignorati.

**3. Lista di documenti**

```json
[
  { "title": "Verbale kickoff Atlas", "text": "…", "author": "Sara Esposito", "date": "2026-09-05" }
]
```

**4. Testo / Markdown**: ogni file `.txt` o `.md` diventa un documento.

---

## Come funziona

```mermaid
flowchart LR
    A[Microsoft Teams<br/>Graph API] --> N[Normalizzazione<br/>thread → documenti]
    F[File JSON / TXT / MD] --> N
    N --> S[Nodi strutturali<br/>Team · Canale · Autori]
    N --> X[Estrazione con LLM<br/>entità + relazioni]
    X --> M[Merge e deduplica<br/>nome normalizzato · alias · voto sul tipo]
    S --> G[(Knowledge graph<br/>Neo4j)]
    M --> G
    G --> UI[Web app React<br/>2D · 3D · ricerca]
    G --> Q[Chiedi al grafo<br/>retrieval + LLM]
    Q --> UI
```

1. **Normalizzazione**: ogni thread Teams (messaggio + risposte) diventa un documento con team, canale, autori, data, link e un'impronta (hash) del contenuto, usata per riconoscere i thread modificati.
2. **Struttura**: team, canali e autori diventano nodi senza bisogno dell'LLM (_Persona → attivo in → Canale → parte di → Team_).
3. **Estrazione**: il testo, diviso in blocchi, viene inviato al tuo LLM con un prompt che chiede entità e relazioni in JSON. Il parser tollera code fence, testo extra e virgole finali.
4. **Merge**: le entità con lo stesso nome normalizzato (senza maiuscole, accenti e punteggiatura) vengono unite. Il tipo finale è quello indicato più spesso dai vari thread; descrizioni e fonti si accumulano.
5. **Correzioni**: rinomine, cambi di tipo, unioni ed eliminazioni sono salvate come proprietà delle entità e applicate anche alle importazioni future.
6. **Domande**: le entità vengono cercate per parole chiave e, se attiva, per similarità semantica (indice vettoriale di Neo4j); si espande il vicinato e si recuperano i thread più citati; l'LLM risponde usando solo questo contesto.

### Modello dati in Neo4j

```
(:Document {id, title, team, channel, authors, date, url, text, hash, extraction})
    -[:MENTIONS {name, type, weight, description}]->
(:Entity {key, editName?, editType?, deleted?, mergedInto?, embedding?})
    -[:RELATES {type, doc, count, cost}]->
(:Entity)
(:Meta {id: 'engbrain', rev, config, embeddingModel, embeddingDims})
```

- `:Document` è la **fonte di verità**: il thread e l'estrazione grezza dell'LLM. Backup e ripristino partono da qui.
- `MENTIONS` e `RELATES` sono la **proiezione interrogabile** di ogni documento. Rielaborare o rimuovere un thread sostituisce solo la sua proiezione, in un'unica transazione, senza lasciare residui. Ogni relazione ricorda il documento da cui proviene.
- Nome, tipo e descrizioni di un'entità si ricavano per voto dalle sue menzioni. Le correzioni manuali (`editName`, `editType`, `deleted`, `mergedInto`) hanno la precedenza e sopravvivono alle reimportazioni.
- **Collegamento** usa l'algoritmo di Dijkstra di APOC (`apoc.algo.dijkstra`, con le relazioni strutturali a costo 3), **Focus** usa `apoc.path.subgraphNodes`: entrambi girano nel database, non nel browser.
- La revisione in `:Meta.rev` cambia a ogni scrittura: il server tiene in cache il grafo aggregato e lo ricarica solo quando la revisione cambia, anche se la modifica arriva da un'altra istanza.

Altri nodi di servizio: `(:Job)` per le importazioni, `(:Lock {id:'ingest'})` per il lock globale, `(:AuditEvent)` per l'audit e `(:SchemaMigration)` per le migrazioni applicate.

Vincoli e indici sono definiti nelle migrazioni `server/db/migrations/*.cypher`, applicate in ordine all'avvio e registrate in `(:SchemaMigration)`: unicità di `Entity.key`, `Document.id`, `Meta.id`, `Job.id` e `Lock.id`, indici su `Entity.mergedInto`, `RELATES.doc`, `Job.status` e `AuditEvent.at`, più l'indice vettoriale `entity_embedding` creato al primo calcolo degli embedding. Per cambiare lo schema aggiungi un nuovo file numerato con istruzioni idempotenti.

### Grafo caricato a richiesta

All'apertura il browser riceve al massimo `GRAPH_MAX_NODES` entità (le più collegate, 4.000 di default) e nessun testo dei thread. Quando il grafo è più grande compare l'indicazione _vista parziale_ e:

- la palette comandi cerca sul server, su tutte le entità;
- selezionare un'entità, metterla a fuoco o trovare un collegamento carica dal server i nodi che mancano, che restano visibili anche dopo un aggiornamento;
- metadati e testo delle fonti si scaricano solo quando apri la scheda di un'entità.

### Importazioni con più istanze

Lo stato delle importazioni vive in Neo4j, non nella memoria del server. Un lock globale con heartbeat garantisce che giri una sola importazione alla volta anche con più istanze dietro un bilanciatore; l'avanzamento e l'annullamento sono visibili da qualunque istanza. Se l'istanza che eseguiva un job si ferma, dopo un minuto senza heartbeat il job risulta _interrotto_ e il lock si libera: rilanciando l'importazione i thread già elaborati vengono saltati. I job conclusi restano consultabili per 30 giorni.

## Configurazione avanzata

Le impostazioni si modificano dall'interfaccia e vengono salvate in Neo4j, così più istanze del server condividono la stessa configurazione. **I segreti non passano mai dall'interfaccia né dal database**: si leggono solo dalle variabili d'ambiente. `npm run dev` e `npm start` caricano automaticamente il file `.env`; le variabili già presenti nell'ambiente hanno la precedenza, quindi in produzione puoi iniettarle da un secret manager (es. Azure Key Vault).

| Variabile | Default | Descrizione |
|---|---|---|
| `NEO4J_URI` | `bolt://localhost:7687` | Indirizzo di Neo4j (anche `neo4j+s://…` per AuraDB o un cluster con TLS) |
| `NEO4J_USER` | `neo4j` | Utente Neo4j |
| `NEO4J_PASSWORD` | — | Password Neo4j (**obbligatoria**) |
| `NEO4J_DATABASE` | `neo4j` | Database da usare |
| `LLM_API_KEY` | — | API key del server LLM, se richiesta |
| `TEAMS_CLIENT_SECRET` | — | Client secret dell'App Registration per Teams |
| `PORT` | `3001` | Porta del backend |
| `HOST` | `127.0.0.1` | Interfaccia di rete. Di default l'app è raggiungibile solo dal tuo PC; `HOST=0.0.0.0` la espone in rete e richiede `AUTH_MODE=entra` |
| `NODE_ENV` | `development` | Con `production` gli errori interni non vengono mostrati al client |
| `TRUST_PROXY` | `false` | `true` se il server sta dietro un reverse proxy (usa `X-Forwarded-*`) |
| `EXPRESS_LIMIT` | `100mb` | Dimensione massima delle richieste (import di file, ripristino) |
| `GRAPH_MAX_NODES` | `4000` | Entità inviate al browser all'apertura; le altre si caricano su richiesta |
| `AUTH_MODE` | `none` | `none` (utente locale, solo su loopback) o `entra` |
| `AUTH_TENANT_ID` | — | Directory (tenant) ID di Entra ID |
| `AUTH_CLIENT_ID` | — | Client ID dell'App Registration dell'API |
| `AUTH_SPA_CLIENT_ID` | `AUTH_CLIENT_ID` | Client ID della SPA, se registrata a parte |
| `AUTH_AUDIENCE` | `api://<AUTH_CLIENT_ID>` | Audience attesa nel token |
| `AUTH_SCOPE` | `<audience>/access_as_user` | Scope richiesto dal browser |
| `AUTH_ADMIN_ROLE` · `AUTH_OPERATOR_ROLE` | `EngBrain.Admin` · `EngBrain.Operator` | App role dei ruoli amministratore e operatore |
| `AUTH_READER_ROLE` | — | Se impostato, app role necessario anche solo per leggere |
| `API_PORT` | `3001` | Porta del backend a cui punta il proxy di `npm run dev` |

**Neo4j in produzione**: la Community Edition del `docker-compose.yml` è un'istanza singola, senza RBAC né backup a caldo. Per un ambiente di produzione usa Neo4j Enterprise (cluster, backup online, controllo degli accessi) o il servizio gestito AuraDB: basta cambiare `NEO4J_URI` e le credenziali, il codice è lo stesso. APOC Core deve essere installato.

Per ripartire da zero usa **Svuota grafo** (icona 🗑️ in alto o **Impostazioni → Dati**); la configurazione resta intatta.

## API REST

Tutte le route sono versionate sotto `/api/v1`. Quelle in `/basic` sono pubbliche; quelle in `/auth` richiedono un access token Entra ID (con `AUTH_MODE=entra`) e il ruolo indicato. Gli errori hanno sempre la forma `{ "error": { "message", "details" } }`.

| Metodo | Endpoint | Ruolo | Descrizione |
|---|---|---|---|
| `GET` | `/api/v1/basic/health` | — | Stato del server e del database (503 se Neo4j non risponde) |
| `GET` | `/api/v1/basic/config` | — | Configurazione del login per il browser |
| `GET` | `/api/v1/auth/me` | lettore | Utente corrente e ruolo |
| `GET` | `/api/v1/auth/graph` | lettore | Le entità più collegate (fino a `GRAPH_MAX_NODES`) e i totali |
| `POST` | `/api/v1/auth/graph/subgraph` | lettore | Entità richieste ed eventuali vicini `{ ids, hops }` |
| `GET` | `/api/v1/auth/graph/path?from=&to=` | lettore | Percorso più breve fra due entità |
| `GET` | `/api/v1/auth/graph/neighborhood/:id?hops=` | lettore | Entità entro 1–3 salti |
| `DELETE` | `/api/v1/auth/graph` | admin | Svuota il grafo |
| `GET` | `/api/v1/auth/entities/search?q=` | lettore | Ricerca di entità sul server |
| `PATCH` | `/api/v1/auth/entities/:id` | operatore | Rinomina / cambia tipo `{ name?, type? }` |
| `POST` | `/api/v1/auth/entities/:id/merge` | operatore | Unisce l'entità in un'altra `{ into }` |
| `DELETE` | `/api/v1/auth/entities/:id` | operatore | Elimina l'entità (anche dalle importazioni future) |
| `POST` | `/api/v1/auth/documents/lookup` | lettore | Metadati di più documenti `{ ids }` |
| `GET` | `/api/v1/auth/documents/:id` | lettore | Documento con il testo |
| `DELETE` | `/api/v1/auth/documents/:id` | operatore | Rimuove un documento e la sua estrazione |
| `POST` | `/api/v1/auth/ask` | lettore | Domanda al grafo `{ question }` |
| `POST` | `/api/v1/auth/ingest/sample` | operatore | Importa i dati di esempio |
| `POST` | `/api/v1/auth/ingest/files` | operatore | Importa file `{ files: [{ name, content }] }` |
| `POST` | `/api/v1/auth/ingest/teams` | operatore | Importa da Teams `{ token?, teamFilter?, maxThreadsPerChannel?, sinceDays? }` |
| `GET` | `/api/v1/auth/jobs/active` · `/api/v1/auth/jobs/:id` | lettore | Stato delle importazioni |
| `POST` | `/api/v1/auth/jobs/:id/cancel` | operatore | Annulla un'importazione |
| `GET` | `/api/v1/auth/settings` | lettore | Impostazioni (senza segreti) |
| `PUT` | `/api/v1/auth/settings` | admin | Aggiorna le impostazioni |
| `POST` | `/api/v1/auth/settings/llm/models` · `/llm/test` | admin | Elenca i modelli · prompt di prova |
| `GET` | `/api/v1/auth/embeddings/status` | lettore | Stato dell'indice semantico |
| `POST` | `/api/v1/auth/embeddings/reindex` | operatore | Ricostruisce l'indice semantico |
| `GET` | `/api/v1/auth/data/graphml` | lettore | Export GraphML |
| `GET` | `/api/v1/auth/data/backup` | admin | Backup JSON |
| `POST` | `/api/v1/auth/data/restore` | admin | Ripristina un backup (409 se un'importazione è in corso) |
| `GET` | `/api/v1/auth/audit` | admin | Ultimi eventi di audit |

## Struttura del progetto

```
EngBrain/
├─ server/                 Backend Node.js (Express)
│  ├─ index.js             App Express, gestione centralizzata degli errori, avvio e arresto
│  ├─ config/              Configurazione dall'ambiente (server, Neo4j, auth, segreti)
│  ├─ db/                  Driver Neo4j, transazioni e revisione del grafo
│  │  └─ migrations/       Vincoli e indici (file .cypher numerati)
│  ├─ auth/                Verifica dei token Entra ID e mappatura dei ruoli
│  ├─ middlewares/         Autenticazione, controllo ruoli, audit
│  ├─ models/              Accesso ai dati: Graph, Settings, Embedding, Job, AuditEvent
│  ├─ routes/              /api/v1 → basic_routes (pubbliche) e secure_routes (autenticate)
│  ├─ services/            Logica applicativa: ingest, llm, extract, sources, teams, ask, exporters, errors
│  ├─ scripts/             Dati demo (seed-demo.js) e migrazione dalla versione su file JSON
│  ├─ sample/              Dati di esempio ed estrazioni precalcolate per la demo
│  └─ tests/               Test automatici (node:test)
├─ client/src/             Frontend React (Vite)
│  ├─ auth.js              Login Entra ID con MSAL
│  ├─ api.js               Client dell'API con token
│  ├─ graph/               Viste 2D (canvas) e 3D (three.js + bloom)
│  ├─ components/          Barra in alto, pannelli, modali, palette comandi…
│  ├─ i18n/locales/        Traduzioni it · en · es · fr · de
│  ├─ theme.js             Tema chiaro / scuro / sistema
│  └─ styles.css           Design system (token, vetro, animazioni)
├─ docs/                   Logo, banner e screenshot di questo README
├─ docker-compose.yml      Neo4j di lavoro e istanza separata per i test
└─ .env.example            Modello delle variabili d'ambiente
```

**Aggiungere una lingua**: copia `client/src/i18n/locales/en.json` in un nuovo file (es. `pt.json`), traduci i valori e registrala in `client/src/i18n/index.js` (`resources` e `LANGUAGES`).

## Sviluppo e test

```bash
npm run db:test   # avvia l'istanza Neo4j dedicata ai test (porta 7688, nessun volume persistente)
npm test          # test del backend (node:test)
npm run dev       # sviluppo con ricaricamento automatico
npm run db:seed   # dati demo nel database di lavoro (non in quello dei test)
```

I test di integrazione girano **solo sull'istanza di test** (`NEO4J_TEST_URI`, di default `bolt://localhost:7688`) e non usano mai `NEO4J_URI`: svuotano il database a ogni test e non devono toccare i dati di lavoro. Se l'istanza di test non è attiva, quei test vengono saltati con un avviso, mentre i test unitari girano comunque. Coprono il parsing delle risposte LLM, la normalizzazione degli import, la proiezione dei documenti, la rielaborazione dei thread modificati, le correzioni manuali (anche le unioni a catena), backup/ripristino/migrazione, la ricerca per parole chiave, percorsi e vicinato in Cypher, il caricamento parziale del grafo, la coda delle importazioni (lock, annullamento, job interrotti), la gestione dei segreti e l'autenticazione (token non validi, scaduti, di un altro tenant, permessi per ruolo).

## Privacy e sicurezza

- **Nessun dato verso servizi esterni**: testi e domande vanno solo all'LLM che configuri tu. Il token Microsoft viene usato esclusivamente per chiamare Microsoft Graph.
- API key e client secret si leggono **solo da variabili d'ambiente** (`.env` o secret manager): non vengono salvati nel database né restituiti al browser, e l'interfaccia non può impostarli.
- `.env` è esclusa da git. Le porte di Neo4j nel `docker-compose.yml` sono esposte solo su `127.0.0.1`.
- Neo4j contiene il testo dei thread importati (fino a 4.000 caratteri ciascuno): proteggi il database e i suoi backup come i dati di Teams da cui provengono.
- Di default il server ascolta **solo su `127.0.0.1`**: dagli altri PC della rete non è raggiungibile.
- Per esporre il server in rete serve il login Entra ID (`AUTH_MODE=entra`): senza, il server non parte con un `HOST` diverso da loopback. I permessi seguono gli app role assegnati in Entra ID e le modifiche sono tracciate nell'audit (vedi [Accesso e ruoli](#accesso-e-ruoli-microsoft-entra-id)).
- Il token resta nella `sessionStorage` del browser e non sopravvive alla chiusura della scheda. Mettere il server dietro HTTPS (reverse proxy con `TRUST_PROXY=true`) è a carico dell'installazione.
- Il grafo rende facile trovare informazioni che prima erano sparse: valuta con il tuo DPO quali team e canali importare.

## Risoluzione dei problemi

| Problema | Soluzione |
|---|---|
| "Impossibile collegarsi a Neo4j" all'avvio | Avvia il database con `npm run db:up` e controlla `NEO4J_URI` e `NEO4J_PASSWORD` in `.env`. Se hai cambiato la password dopo il primo avvio del container, quella vecchia resta valida: ricrea il volume con `docker compose down -v` (cancella i dati) |
| Errore `apoc.…` "no procedure with the name" | Il plugin APOC non è installato sull'istanza Neo4j: nel compose è già incluso, su altre installazioni va aggiunto APOC Core |
| "Impossibile contattare http://localhost:11434" | L'LLM non è avviato o l'URL è sbagliato. Con Ollama: `ollama serve` e `ollama list` |
| Errore 400 durante l'estrazione con LM Studio o altri server | Disattiva **Forza output JSON** nelle impostazioni |
| "La risposta del modello non contiene JSON" | Il modello è troppo piccolo o non segue le istruzioni: prova un modello più grande o abbassa la temperatura |
| Importazione molto lenta | Usa un modello più piccolo, riduci "Thread massimi per canale" o, se il server lo regge, aumenta **Richieste parallele** |
| Timeout | Aumenta il **Timeout** nelle impostazioni (i modelli grandi su CPU possono impiegare minuti) |
| Teams: errore 403 | Mancano i permessi o il consenso dell'amministratore (vedi [Collegare Microsoft Teams](#collegare-microsoft-teams)) |
| Teams: errore 401 | Il token è scaduto: generane uno nuovo |
| La vista 3D è vuota o lenta | Il browser non ha WebGL o l'accelerazione hardware è disattivata: usa la vista 2D |
| Entità duplicate con nomi simili | Il merge automatico avviene per nome normalizzato: unisci a mano le varianti con **⋯ → Unisci con…** |
| L'app non è raggiungibile da un altro PC | È voluto: il server ascolta solo su `127.0.0.1`. Vedi la variabile `HOST` e [Accesso e ruoli](#accesso-e-ruoli-microsoft-entra-id) |
| Il server non parte: "espone il server in rete senza autenticazione" | Con `HOST` diverso da loopback serve `AUTH_MODE=entra` |
| Login Entra: errore 401 "audience" o "issuer" | Controlla `AUTH_CLIENT_ID`/`AUTH_AUDIENCE` e che lo scope richiesto sia quello dell'API (`api://<client-id>/access_as_user`) |
| Pulsanti Importa o Impostazioni assenti | L'utente non ha l'app role `EngBrain.Operator` o `EngBrain.Admin`: assegnalo in **Enterprise applications → Users and groups** e rifai il login |
| "Chiedi" non mostra il badge _ricerca semantica_ | Indice non costruito o modello di embedding non disponibile: **Impostazioni → Estrazione → Ricostruisci indice** |

## Limiti attuali e roadmap

- [x] Ricerca semantica con embeddings per "Chiedi al grafo"
- [x] Rielaborazione dei thread che ricevono nuove risposte
- [x] Correzione manuale delle entità (rinomina, tipo, unione, eliminazione)
- [x] Backup/ripristino ed export GraphML
- [ ] Suggerimenti automatici di duplicati da unire (LLM / similarità)
- [ ] Lettura dei file condivisi (SharePoint/OneDrive) e delle chat 1:1 o di gruppo
- [ ] Filtro temporale (com'era la conoscenza a una certa data)
- [ ] Risposte in streaming
- [ ] Importazioni pianificate (es. ogni notte)
- [x] Storage su database a grafo (Neo4j) con indice vettoriale
- [x] Caricamento del grafo a richiesta (entità più collegate all'apertura, il resto per area)
- [ ] Ricerca per parole chiave con indice full-text di Neo4j
- [x] Coda delle importazioni persistente in Neo4j, sicura con più istanze
- [x] Login Microsoft Entra ID con ruoli (lettore, operatore, amministratore) e audit
- [ ] Permessi per team e canale (vedere solo la conoscenza dei team di cui si fa parte)
- [ ] Modifica manuale delle relazioni dalla UI

---

<sub>Gli screenshot sono stati generati con i dati di esempio inclusi nel progetto e un'estrazione simulata: con il tuo modello entità e relazioni potranno variare. Nomi di persone e aziende sono fittizi.</sub>
