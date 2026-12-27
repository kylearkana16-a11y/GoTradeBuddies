# Code signing for TradeAxis Connector (P2K.9)

**The installer is not signed.** Windows shows "Unknown publisher" and SmartScreen warns. No certificate was bought. Public release waits for one.

Two different signatures: the **release signature** (`connector-distribution.md`) lets an installed connector trust an update. An **Authenticode certificate** lets Windows
name the publisher. Neither replaces the other.

## Options and cost (read 2026-12-27; check again before buying)

| Option | Cost | Who can get it | SmartScreen |
|---|---|---|---|
| Azure Artifact Signing | about $9.99 a month | Organizations in the USA, Canada, EU, UK, Australia, New Zealand, Japan, South Korea, Singapore, Switzerland, Norway, Israel. Individuals: USA and Canada only | Warnings until reputation grows |
| OV certificate (DigiCert, Sectigo, SSL.com …) | about $150 to $300 a year, plus a token or cloud signing where not included | Worldwide, organizations; some sellers also verify individuals | The same |
| EV certificate | from about $400 a year | Worldwide, registered organizations | The same: no instant trust since 2024. Not worth the extra price for this |
| Self-signed, or none | free | | Strong warning. Never tell a user to trust a self-signed root |

Recommendation: Azure Artifact Signing if the owner's legal entity is in a listed country, otherwise an OV certificate with cloud signing. The first question is who the publisher is:
the verified legal name is what every user will see.

Sources: [Microsoft: code signing options](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options),
[Artifact Signing prerequisites](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart).

## Rules

- Private keys stay in a hardware token or the provider's service, never in a file, the repository or a CI variable. A person approves each signature, with two-step sign-in.
- SHA-256 and an RFC 3161 timestamp on every file, so that a signature stays valid after the certificate ends.
- Certificates live at most 458 days. Renew 30 days earlier with the same legal name, so that reputation carries over as far as Windows allows.
- Sign the app, Setup and the uninstaller. Third-party libraries keep their own state; do not sign them as ours.
- Never ask users to switch off SmartScreen or an antivirus.

## Doing it

The build is ready. Name a command that signs and timestamps the file `$f`, then build:

```powershell
$env:TRADEAXIS_SIGN_COMMAND = 'signtool sign /fd SHA256 /tr <timestamp address> /td SHA256 <certificate options> $f'
powershell -ExecutionPolicy Bypass -File connector-desktop\build\build.ps1
```

`build.ps1` signs the app, lets Inno Setup sign Setup and the uninstaller, and stops unless Windows calls the signatures valid and timestamped. The release statement and the dashboard
then say "signed" by themselves. This path was checked for syntax only: without a certificate it has never signed a real file.

## SmartScreen and antivirus

- Reputation belongs to the file and to the signer. Every unsigned build starts from zero; with one steady publisher later releases profit from earlier ones.
- An update that the connector starts itself does not pass SmartScreen's download prompt, as with other apps that update themselves. The release signature is the protection there.
- PyInstaller apps are sometimes reported by mistake. Before a public release scan the final file, and send a wrong report to Microsoft
  (<https://www.microsoft.com/wdsi/filesubmission>) and the vendor concerned. Sending uploads the file, so do it only for a file that will be public.
