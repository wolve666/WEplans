# Sito vetrina di WEplans

Sito statico (solo HTML e CSS, nessun build) pronto da pubblicare. Non è ancora online.

- `index.html`: presentazione, schermate, download dell'APK, piani, domande frequenti
- `privacy.html`: privacy policy dell'app e del sito
- `css/site.css`: stile "agenda al sole", lo stesso dell'app
- `fonts/`: Fraunces e Manrope ospitati qui (niente Google Fonts, niente cookie)
- `img/screens/`: schermate dell'app

Il pulsante di download punta sempre all'ultima versione:
`https://github.com/wolve666/WEplans/releases/latest/download/weplans.apk`

## Prima di pubblicare
Nella privacy policy completa i due campi evidenziati: nome del titolare ed email di contatto.

## Come pubblicarlo (gratis)
**GitHub Pages**: in Settings → Pages scegli *GitHub Actions* come sorgente, poi aggiungi `.github/workflows/pages.yml`:

```yaml
name: Sito
on:
  push: { branches: [main], paths: ['site/**'] }
  workflow_dispatch:
permissions: { contents: read, pages: write, id-token: write }
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: { name: github-pages, url: '${{ steps.d.outputs.page_url }}' }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/upload-pages-artifact@v3
        with: { path: site }
      - id: d
        uses: actions/deploy-pages@v4
```

Il sito sarà su `https://wolve666.github.io/WEplans/`. Tutti i link sono relativi, quindi funziona anche in una sottocartella.

**Dominio tuo, più avanti**: copia il contenuto di `site/` su qualunque hosting statico, oppure con GitHub Pages aggiungi il dominio in Settings → Pages.
