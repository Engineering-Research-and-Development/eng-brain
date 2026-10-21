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

- **Node.js 20+** (testato con Node 23)
- Un **LLM** raggiungibile via HTTP. La strada più semplice è [Ollama](https://ollama.com) sul tuo PC.
- Browser moderno (Edge, Chrome, Firefox, Safari) con WebGL per la vista 3D
- _Facoltativo:_ accesso a Microsoft Graph per leggere Teams (vedi [Collegare Microsoft Teams](#collegare-microsoft-teams))

## Installazione e avvio

```bash
npm install
npm run dev
```

Apri **http://localhost:5173**. Il backend gira sulla porta `3001`; Vite fa da proxy per le chiamate `/api`.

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
4. In EngBrain: **Impostazioni → Microsoft Teams**, inserisci Tenant ID, Client ID e Client secret, poi **Salva**.

> ⚠️ In modalità applicativa `ChannelMessage.Read.All` è una **[protected API](https://learn.microsoft.com/graph/teams-protected-apis)**: oltre al consenso dell'admin va richiesta l'abilitazione a Microsoft tramite il form dedicato.

### Filtri di importazione

| Campo | Significato |
|---|---|
| Filtra team | Nomi (anche parziali) separati da virgola; vuoto = tutti |
| Thread massimi per canale | Limita il volume, utile per una prima prova |
| Solo ultimi N giorni | Considera solo i thread modificati di recente (0 = tutti) |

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
    S --> G[(Knowledge graph<br/>graph.json)]
    M --> G
    G --> UI[Web app React<br/>2D · 3D · ricerca]
    G --> Q[Chiedi al grafo<br/>retrieval + LLM]
    Q --> UI
```

1. **Normalizzazione**: ogni thread Teams (messaggio + risposte) diventa un documento con team, canale, autori, data, link e un'impronta (hash) del contenuto, usata per riconoscere i thread modificati.
2. **Struttura**: team, canali e autori diventano nodi senza bisogno dell'LLM (_Persona → attivo in → Canale → parte di → Team_).
3. **Estrazione**: il testo, diviso in blocchi, viene inviato al tuo LLM con un prompt che chiede entità e relazioni in JSON. Il parser tollera code fence, testo extra e virgole finali.
4. **Merge**: le entità con lo stesso nome normalizzato (senza maiuscole, accenti e punteggiatura) vengono unite. Il tipo finale è quello indicato più spesso dai vari thread; descrizioni e fonti si accumulano.
5. **Correzioni**: rinomine, cambi di tipo, unioni ed eliminazioni sono salvate a parte e applicate ogni volta che il grafo viene ricostruito.
6. **Domande**: le entità vengono cercate per parole chiave e, se attiva, per similarità semantica; si espande il vicinato e si recuperano i thread più citati; l'LLM risponde usando solo questo contesto.

L'archivio salva **i documenti con la loro estrazione**, non il grafo finale: nodi e relazioni vengono ricalcolati quando qualcosa cambia. Per questo un thread può essere rielaborato o rimosso in modo pulito, senza lasciare residui.

## Configurazione avanzata

La configurazione si fa dall'interfaccia e viene salvata in `server/data/config.json`. Variabili d'ambiente disponibili:

| Variabile | Default | Descrizione |
|---|---|---|
| `PORT` | `3001` | Porta del backend |
| `HOST` | `127.0.0.1` | Interfaccia di rete. Di default l'app è raggiungibile solo dal tuo PC; `HOST=0.0.0.0` la espone in rete (prima aggiungi un'autenticazione) |
| `ENGBRAIN_DATA_DIR` | `server/data` | Cartella di configurazione, grafo e indice semantico (utile per più istanze o per un volume Docker) |
| `API_PORT` | `3001` | Porta del backend a cui punta il proxy di `npm run dev` |

Per ripartire da zero usa **Svuota grafo** (icona 🗑️ in alto o **Impostazioni → Dati**); la configurazione resta intatta.

## API REST

| Metodo | Endpoint | Descrizione |
|---|---|---|
| `GET` | `/api/config` | Configurazione corrente (senza segreti) |
| `PUT` | `/api/config` | Aggiorna la configurazione |
| `POST` | `/api/llm/models` | Elenca i modelli del server LLM |
| `POST` | `/api/llm/test` | Invia un prompt di prova |
| `GET` | `/api/graph` | Nodi, relazioni e documenti |
| `DELETE` | `/api/graph` | Svuota il grafo |
| `POST` | `/api/ingest/sample` | Importa i dati di esempio |
| `POST` | `/api/ingest/files` | Importa file `{ files: [{ name, content }] }` |
| `POST` | `/api/ingest/teams` | Importa da Teams `{ token?, teamFilter?, maxThreadsPerChannel?, sinceDays? }` |
| `GET` | `/api/jobs/:id` · `/api/jobs/active` | Stato di un'importazione |
| `POST` | `/api/jobs/:id/cancel` | Annulla un'importazione |
| `POST` | `/api/ask` | Domanda al grafo `{ question }` |
| `PATCH` | `/api/entities/:id` | Rinomina / cambia tipo `{ name?, type? }` |
| `POST` | `/api/entities/:id/merge` | Unisce l'entità in un'altra `{ into }` |
| `DELETE` | `/api/entities/:id` | Elimina l'entità (anche dalle importazioni future) |
| `DELETE` | `/api/documents/:id` | Rimuove un documento e la sua estrazione |
| `GET` | `/api/export/backup` · `/api/export/graphml` | Backup JSON · export GraphML |
| `POST` | `/api/import/backup` | Ripristina un backup |
| `GET` | `/api/embeddings/status` | Stato dell'indice semantico |
| `POST` | `/api/embeddings/reindex` | Ricostruisce l'indice semantico |

## Struttura del progetto

```
EngBrain/
├─ server/                 Backend Node.js (Express)
│  ├─ index.js             API REST
│  ├─ llm.js               Client Ollama / OpenAI-compatibile
│  ├─ extract.js           Prompt ed estrazione di entità e relazioni
│  ├─ graphStore.js        Documenti + correzioni → grafo derivato, persistenza, migrazione
│  ├─ embeddings.js        Indice semantico incrementale
│  ├─ exporters.js         Export GraphML
│  ├─ jobs.js              Importazioni asincrone con avanzamento
│  ├─ sources.js           Normalizzazione export / Graph / file → documenti
│  ├─ teams.js             Connettore Microsoft Graph
│  ├─ ask.js               "Chiedi al grafo"
│  ├─ sample/              Dati di esempio
│  └─ test/                Test automatici (node:test)
├─ client/src/             Frontend React (Vite)
│  ├─ graph/               Viste 2D (canvas) e 3D (three.js + bloom), percorsi e vicinato
│  ├─ components/          Barra in alto, pannelli, modali, palette comandi…
│  ├─ i18n/locales/        Traduzioni it · en · es · fr · de
│  ├─ theme.js             Tema chiaro / scuro / sistema
│  └─ styles.css           Design system (token, vetro, animazioni)
└─ docs/                   Logo, banner e screenshot di questo README
```

**Aggiungere una lingua**: copia `client/src/i18n/locales/en.json` in un nuovo file (es. `pt.json`), traduci i valori e registrala in `client/src/i18n/index.js` (`resources` e `LANGUAGES`).

## Sviluppo e test

```bash
npm test        # test del backend e degli algoritmi del grafo (node:test, nessuna dipendenza extra)
npm run dev     # sviluppo con ricaricamento automatico
```

I test usano un archivio temporaneo e non toccano i dati in `server/data/`. Coprono il parsing delle risposte LLM, la normalizzazione degli import, la costruzione del grafo, la rielaborazione dei thread modificati, le correzioni manuali, backup/ripristino/migrazione, la ricerca per parole chiave, i percorsi e il vicinato.

## Privacy e sicurezza

- **Nessun dato verso servizi esterni**: testi e domande vanno solo all'LLM che configuri tu. Il token Microsoft viene usato esclusivamente per chiamare Microsoft Graph.
- API key e client secret restano sul server (`server/data/config.json`) e non vengono mai restituiti al browser.
- `server/data/` è esclusa da git: non committare grafo e configurazione.
- Il server ascolta **solo su `127.0.0.1`**: dagli altri PC della rete non è raggiungibile.
- ⚠️ L'MVP **non ha autenticazione**: prima di esporlo in rete con `HOST=0.0.0.0` e condividerlo con i colleghi aggiungi un login (es. Microsoft Entra ID / MSAL).
- Il grafo rende facile trovare informazioni che prima erano sparse: valuta con il tuo DPO quali team e canali importare.

## Risoluzione dei problemi

| Problema | Soluzione |
|---|---|
| "Impossibile contattare http://localhost:11434" | L'LLM non è avviato o l'URL è sbagliato. Con Ollama: `ollama serve` e `ollama list` |
| Errore 400 durante l'estrazione con LM Studio o altri server | Disattiva **Forza output JSON** nelle impostazioni |
| "La risposta del modello non contiene JSON" | Il modello è troppo piccolo o non segue le istruzioni: prova un modello più grande o abbassa la temperatura |
| Importazione molto lenta | Usa un modello più piccolo, riduci "Thread massimi per canale" o, se il server lo regge, aumenta **Richieste parallele** |
| Timeout | Aumenta il **Timeout** nelle impostazioni (i modelli grandi su CPU possono impiegare minuti) |
| Teams: errore 403 | Mancano i permessi o il consenso dell'amministratore (vedi [Collegare Microsoft Teams](#collegare-microsoft-teams)) |
| Teams: errore 401 | Il token è scaduto: generane uno nuovo |
| La vista 3D è vuota o lenta | Il browser non ha WebGL o l'accelerazione hardware è disattivata: usa la vista 2D |
| Entità duplicate con nomi simili | Il merge automatico avviene per nome normalizzato: unisci a mano le varianti con **⋯ → Unisci con…** |
| L'app non è raggiungibile da un altro PC | È voluto: il server ascolta solo su `127.0.0.1`. Vedi la variabile `HOST` |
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
- [ ] Storage su database a grafo (Neo4j) per volumi elevati
- [ ] Login Microsoft Entra ID e permessi per team
- [ ] Modifica manuale delle relazioni dalla UI

---

<sub>Gli screenshot sono stati generati con i dati di esempio inclusi nel progetto e un'estrazione simulata: con il tuo modello entità e relazioni potranno variare. Nomi di persone e aziende sono fittizi.</sub>
