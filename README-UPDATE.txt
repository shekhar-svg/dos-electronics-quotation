DOS ELECTRONICS QUOTATION APP - PRINT READABILITY UPDATE

This update keeps the existing quotation designs, Supabase connection, login, customer register and quotation history.

PRINT IMPROVEMENTS
- Larger and clearer company heading and quotation title.
- More readable customer details, quotation metadata and item table.
- Larger totals, amount-in-words and terms text.
- Improved spacing and padding for a neater A4 printout.
- Keeps the print-only quotation area; the login and editor screens are not printed.
- Long quotations can continue to another page rather than shrinking the text until it is unreadable.

HOW TO UPDATE
1. Keep a backup of your current app folder.
2. Replace index.html, Style.css and quotation.js with the files in this folder.
3. Keep your existing Supabase project and settings unchanged.
4. Upload/commit the updated files to your existing GitHub Pages repository.
5. Open the hosted app, open a quotation preview and press Print.

PRINT SETTINGS
- Paper: A4
- Layout: Portrait
- Margins: Default (the app applies its own print margins)
- Scale: Default / 100%
- Turn off browser Headers and footers

MOBILE
Open the deployed HTTPS app URL in Chrome on Android or Safari on iPhone, sign in, and use the app normally. For a mobile PDF, open quotation preview and use Print / Save as PDF where available. For an app icon, use Chrome menu > Install app or Add to Home screen (Android), or Safari Share > Add to Home Screen (iPhone).

The same Supabase database is used, so internet access is required for login and shared quotation data.
