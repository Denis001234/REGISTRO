# Ricevute Waiblingen Ink

App per ricevute, scontrini e fatture di Waiblingen Ink (Denis Cicala & Linda Salihu-Cicala GbR).
Tutto gratuito: GitHub Pages + Google Apps Script + Google Drive/Fogli + Gemini (piano gratuito).

## Architettura

| Parte | Dove | Cosa fa |
|---|---|---|
| `index.html`, `app.js`, `config.js` | GitHub Pages | App installabile (iPhone, Android, iPad, computer). Nessun segreto nel codice. |
| `apps-script/login` | Apps Script, esegue come l'utente | Legge l'email Google di chi entra, controlla la lista `USERS`, rilascia un token firmato (HMAC, 7 giorni) e rimanda all'app. |
| `apps-script/api` (MODE=main) | Apps Script su info.gardenoftattoo, esegue come info | Archivio su Fogli, foto su Drive, lettura Gemini, assistente, import email ogni ora, backup ogni notte, registro di ogni azione. |
| `apps-script/api` (MODE=collector) | Apps Script su denisrider00 | Ogni ora legge le email di denisrider00 e manda le spese all'API principale come "da confermare". |

## Dati (formato aperto, portabile)

- Foglio Google `Ricevute Waiblingen Ink · Archivio`, scheda **Docs**: una riga per documento.
  Colonne: `id,type,art,client,vendor,number,date,total,rate,cat,due,iban,note,src,mailUrl,msgId,photoId,mime,status,priv,owner,createdAt,createdBy,updatedAt,updatedBy,deleted,deletedAt,deletedBy`
  - `type`: `cliente` (ricevuta emessa), `acquisto` (spesa pagata), `fattura` (da pagare)
  - `art`: `D` Denis, `G` Giova Tattoos (flusso A), `W` Waiblingen Ink verso tatuatore
  - `status`: `confirm` = da confermare Studio/Privata. Le spese private non entrano nell'archivio: "Privata" cancella il documento per sempre.
  - Niente si cancella davvero: lo storno imposta `deleted`, `deletedAt`, `deletedBy`.
- Scheda **Log**: `quando, chi, azione, id, dettagli` (ogni caricamento, modifica campo per campo con prima/dopo, storno, import, backup).
- Cartella Drive `Waiblingen Ink Ricevute/`: `Foto/`, `Da email/`, `Backup/` (ogni notte .xlsx + .json, 60 giorni).

Per migrare a un altro sistema: scaricare il foglio (xlsx/csv) e la cartella Drive. Il JSON di backup contiene tutto.

## API (POST text/plain, JSON)

`{token, action, ...}` con action: `me`, `list`, `save {doc, photo(base64), mime}`, `del {id}`, `read {photo, mime}`, `photo {id}`, `history {id}`, `ask {q}`, `importNow`.
Ruoli: `admin` (tutto), `viewer` (sola lettura, niente documenti privati). Le scritture sono bloccate lato server.

## Sicurezza

- Accesso solo con account Google in `USERS`; token firmato con `SECRET` (mai nel codice dell'app); il login rimanda solo a `APP_URL`.
- Chiave Gemini solo nelle proprietà dello script.
- L'AI estrae campi fissi e non può fare azioni (niente invii, niente pagamenti).
- Tutto il testo mostrato nell'app è trattato come testo (niente HTML eseguibile); Content-Security-Policy restrittiva.
- Controllo del 18/11/2026 (Gitleaks + Semgrep, script `sicurezza/controllo-sicurezza.sh`, da lanciare prima di ogni pubblicazione):
  testi che cominciano con = + - @ salvati come testo (niente formule nel Foglio o in Excel), il collector accetta solo il token del suo progetto (`COLLECT_AUD`),
  link "email originale" solo verso mail/drive/docs.google.com, chi è in sola lettura non vede foto e cronologia dei documenti privati,
  firma del token confrontata a tempo costante, le email e l'archivio sono trattati dall'AI solo come dati, librerie PDF/Excel servite dall'app stessa (`lib/`, niente CDN),
  utenti solo nella proprietà `USERS` (nessuna email nel codice).
- Fatture via email su info da un mittente mai visto: entrano "da confermare" con la nota "mittente nuovo". Confermando (Studio) il mittente diventa conosciuto. Impronte cifrate nella scheda nascosta `Mittenti`, riempita al primo avvio con chi ha già scritto a info.
- Nota privacy: Gemini gratuito può usare i contenuti per migliorare i servizi Google. Per la versione definitiva valutare un'alternativa.

## Installazione

1. GitHub Pages su questo repository (branch `main`, cartella root).
2. Progetto Apps Script **API** su info: incollare `apps-script/api/*`, proprietà `SECRET`, `USERS`, `GEMINI_KEY`, `MODE=main`, `COLLECT_SECRET`, `IMPORT_FROM`; eseguire `setup()`; Deploy → Web app (Execute as: Me, Access: Anyone).
3. Progetto Apps Script **LOGIN**: incollare `apps-script/login/*`, proprietà `SECRET`, `USERS`, `APP_URL`; Deploy → Web app (Execute as: User accessing, Access: Anyone with Google account).
4. Progetto Apps Script **collector** su denisrider00: stesso codice API, proprietà `MODE=collector`, `MAIN_URL`, `COLLECT_SECRET`, `GEMINI_KEY`, `IMPORT_FROM`; eseguire `setup()`.
5. Inserire i due URL in `config.js`.
6. Mac mini: Google Drive per desktop con l'account info sincronizza `Backup/` sul disco; da lì una copia su iCloud.

## Blocco dell'app (22/11/2026)

`lock.js`, caricato per primo: codice a 4 cifre obbligatorio per chi è collegato (impronta PBKDF2-SHA256, 150.000 iterazioni, solo sul dispositivo) + Face ID/Touch ID facoltativo tramite passkey del dispositivo (WebAuthn, verifica utente obbligatoria). Si chiede a ogni apertura e dopo 1 minuto fuori dall'app; uscendo, i dati si coprono subito. Dopo 5 codici sbagliati: codice e accesso cancellati, si rientra con Google e si sceglie un codice nuovo. Ogni dispositivo ha il suo codice.

## Documenti (archivio dello studio, dal 18/11/2026)

Interruttore Ricevute | Documenti in alto, solo per amministratori. File: `docs.js`, `docs.css`; API: azioni `dList dPage dGroup dSave dUpdate dDel dPdf dSecRename dAsk dAgent dApply` in `apps-script/api/Code.gs`.
- Dati separati dalla contabilità: foglio `Documenti Waiblingen Ink · Archivio` e cartella Drive `Waiblingen Ink Documenti/<GbR nuova|GbR vecchia>/<sezione>/` (proprietà `D_SHEET_ID`, `D_FOLDER_ID`, `D_SECTIONS`), creati al primo uso. Mai negli export, mai visibili in sola lettura.
- Foto lette solo da Claude (mai Gemini). L'app legge ogni pagina, Claude le raggruppa in documenti, il PDF lo crea l'app (jsPDF) e lo manda già pronto.
- Sezioni dinamiche (Claude ne crea di nuove), GbR vecchia o nuova decisa da Claude, lettere che sembrano private segnalate "da controllare".
- Archivio (22/11/2026): scheda "Archivio" con anteprime (prima pagina, salvate sul telefono in IndexedDB), visore a tutto schermo che scorre pagina per pagina (destra/sinistra) nell'ordine scelto (ultimi caricati, data lettera, mittente, oggetto, sezione, scadenza, importo, pagine), cambio sezione dal visore. PDF disegnati con pdf.js 3.11.174 legacy in `lib/` (eval spento).
- Pagine di una lettera già archiviata (22/11/2026): nel visore "＋ Aggiungi foto qui" (inserisce dopo la pagina guardata) e "Togli pagina" (doppio tocco). L'app rifà il PDF con pdf-lib 1.17.1 (MIT, `lib/`), lo salva come documento nuovo con gli stessi dati e solo dopo sposta il vecchio in `Eliminati` (recuperabile).
- Tedesco (22/11/2026): colonna nuova `de` nel foglio Docs (JSON con subject, summary, dueWhat in tedesco); l'italiano originale non cambia. L'app in DE mostra la traduzione e i nomi tedeschi delle sezioni standard (solo a schermo). Nuovi documenti: Claude scrive anche il tedesco (dMeta). Vecchi documenti: azione `dTr` (12 per volta, scrive SOLO la colonna `de`) chiamata in sottofondo dall'app in DE, oppure `traduciDocumentiInTedesco()` dall'editor. Modifica in DE = aggiorna solo il tedesco; modifica in IT = l'italiano cambia e il tedesco si ritraduce.
- Sezioni: si può scriverne una nuova a mano (scheda documento, revisione dopo le foto, visore). Se nessuna sezione esistente va bene, la nuova prende il nome del mittente (es. Stadtwerke Waiblingen).
- Importi (22/12/2026): ogni pagina si legge 3 volte in parallelo con Claude Sonnet (`D_MODEL`, proprietà facoltativa): lettura + 2 controlli solo sugli importi, con euro e centesimi in campi separati. Colonna `amountCheck`: `3x` (confermato), `mano` (scritto o confermato da Denis/Linda), `diff` (letture diverse: nessuna cifra data per sicura, l'app non archivia finché non si scrive l'importo). Le cifre non confermate si tolgono anche dai testi. Archivio vecchio: `provaImporti()` (solo lettura) e `correggiImporti()` dall'editor. Prove: `node sicurezza/prova-importi.js`.
- Promemoria (una sola email al giorno, proprietà `D_REM_DAY`): trigger `dReminders` ogni giorno alle 8, email agli amministratori (non a info) 3, 2, 1 giorno prima e il giorno stesso. Backup del foglio in `Backup/` con il backup notturno.

## Stato del progetto (11 novembre 2026), per riprendere il lavoro in una chat nuova

Fatto e online:
- Foto lette dall'AI (Claude Haiku prima, Gemini riserva), import email info + denisrider00 (collector), archivio, Cerca, Chiedi.
- Riepilogo per artista, stampa/PDF/invio singoli e multipli, 4 modelli export, export di quello che vedi (Archivio, Cerca).
- Annulla/Ripeti 24 ore (scheda Undo), cartella unica Drive "Tutte le ricevute" per mese.
- "Fai per me" (solo admin): filtri capiti dall'AI, conti fatti dall'app, modifiche con anteprima e conferma, righe degli scontrini lette dalla foto e salvate nella scheda Articoli (prodotti, quantità, ultima volta).
- Doppioni: unione automatica (numero di riferimento in comune, oppure stesso importo + date entro 3 giorni + stesso fornitore); copie stornate da `doppioni@sistema`. Pulizia archivio fatta l'11/11 (13 copie).
- Spese private (decisione di Denis dell'11/11): NON entrano nell'app. All'import email l'AI decide studio/privata/dubbio: privata = scartata (nessuna riga, foto, registro o backup; l'email resta nella casella); dubbio = da confermare. "Privata" (o "È privata: elimina" nella scheda) cancella il documento per sempre con foto, Log, Undo, Articoli e doppioni stornati, senza annulla. Marketplace decisi dall'articolo. I fornitori privati si ricordano solo come impronta cifrata (VENDOR_PRIV), quelli dello studio in VENDOR_USE.
- PayPal privato e carta privata: le email di PayPal arrivate su denisrider00 (PayPal privato) e quelle che citano una carta privata (ultime 4 cifre nella proprietà dello script `PRIV_CARDS`, es. `["1234"]`, impostata in entrambi i progetti e mai nel codice) non entrano mai: il collector non le manda, l'API le scarta anche se arrivano su info, e se l'AI legge la carta privata in un PDF la spesa viene scartata. Le email dei negozi decidono l'articolo come sempre. `candidatiPrivati()` (API) e `controllaPrivate()` (collector) elencano quelle già importate senza toccare niente; `eliminaScelti()` cancella gli id messi nella proprietà `DA_ELIMINARE`.
- Pulizia una tantum `pulisciPersonali()` (Esegui dall'editor dopo il deploy): toglie le vecchie spese `pers`/`priv`, cancella le cartelle Personali Denis e Privati, ricrea i backup puliti e un foglio archivio nuovo senza cronologia delle versioni (stessi permessi). `contaPrivate()` conta senza toccare niente.

Nota: le copie locali dei backup già scaricate fuori da Drive (iCloud, Time Machine) non si possono ripulire da qui.

Come si pubblica:
- App: copiare `index.html` e `app.js` qui, alzare `app.js?v=N` in index.html, commit e push su main (GitHub Pages).
- API: progetto Apps Script "Ricevute API" sull'account info (script.google.com/u/1), incollare il codice nell'editor, salvare, poi Esegui il deployment > Gestisci deployment > matita > Versione: Nuova versione > Esegui il deployment. Il codice qui in `apps-script/api/Code.gs` è sempre identico a quello pubblicato.
