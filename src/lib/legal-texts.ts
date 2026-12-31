import type { LegalId } from "./legal";
import { OPERATOR, operatorConfirmed } from "./legal";

/**
 * P2L-LEGAL-DRAFT: the full draft texts. They describe what the code does today; a change to what is collected, kept or shared changes the text and
 * its version. `review` is a question for the qualified reviewer: it appears in the review package only, never on the page.
 */
export type LegalBlock = string | { list: string[] } | { head: string[]; rows: string[][] };
export interface LegalSection { heading: string; body: LegalBlock[]; review?: string[] }

export const OPERATOR_PENDING = `${OPERATOR.platform} is a brand. Its operator uses the provisional name ${OPERATOR.provisionalName}, which is neither a person nor a registered business. A business registration is pending. The legal name of the individual or registered business that operates the platform is not confirmed yet. It will be stated here before this document takes effect.`;
const operator = operatorConfirmed() ? `The operator is ${OPERATOR.legalName}, ${OPERATOR.country}.` : `The platform is operated from the ${OPERATOR.country}. ${OPERATOR_PENDING}`;
const { email } = OPERATOR;

export const LEGAL_TEXTS: Record<LegalId, LegalSection[]> = {
  terms: [
    {
      heading: "Who we are",
      body: [
        `GoTradeBuddies ("we", "the service") is a trading journal, analytics and portfolio management platform. ${operator}`,
        "GoTradeBuddies is not presented as a registered corporation. It is not a broker, custodian, investment adviser, fund manager or trade execution service, and it holds no licence as one.",
      ],
      review: ["Who contracts with the user: an individual, a sole proprietorship with a registered business name, or a corporation?", "Must an address and a telephone number be published before the service charges a fee (RA 11967, section 23(f))?"],
    },
    {
      heading: "What the service does",
      body: [
        "You can record and analyze trading accounts, trades, journal notes, strategies, expenses, payouts, certificates and reports. Records come from what you enter, from reports you import and, if you choose, from read-only synchronization with MetaTrader 5.",
        "The service does not place, change or close trades, does not hold money and does not give access to a broker. The Trading Disclaimer explains the limits of its figures.",
      ],
    },
    {
      heading: "Who may use it",
      body: ["You must be at least 18 years old and able to enter into a contract. You use the service for yourself and not for somebody who has not allowed it."],
      review: ["Is 18 the right minimum age? The app asks no date of birth and does not check age.", "Are there countries from which the service should not be offered?"],
    },
    {
      heading: "Your account",
      body: [
        "To register you give your name, an email address you control and a password, and you confirm the address with a code or link sent to it. Each user gets one private workspace.",
        { list: ["Give accurate information and keep it up to date.", "Keep your password secret and do not share your account.", "End sessions you do not recognize in Settings, and write to us if you think somebody else used your account.", "You are responsible for what is done through your account unless the law says otherwise."] },
      ],
    },
    {
      heading: "Records you supply",
      body: ["Figures are only as good as the records behind them. You are responsible for the records you enter, import or synchronize, and for checking them against your broker's or prop firm's statements. Do not add another person's information unless you have the right to."],
    },
    {
      heading: "Permitted use",
      body: ["You may use the service for your own journaling, analysis and record keeping. The Acceptable Use Policy lists what is not allowed. You may not resell the service or offer it as your own."],
    },
    {
      heading: "Your content",
      body: ["Your records, notes and files remain yours. You allow us to store, copy, process and display them only as far as needed to run the service for you, keep it secure and make backups. This permission ends when the content is deleted, except for copies in encrypted backups made earlier, which the Data Retention and Deletion Policy describes."],
    },
    {
      heading: "Our intellectual property",
      body: ["The software, the GoTradeBuddies name and logo and the TAKI character belong to the operator or its licensors. You get a personal, non-exclusive and non-transferable permission to use them through the service. Names of brokers, prop firms and trading platforms belong to their owners, and using them here does not mean that they endorse us."],
      review: ["Who owns the name, the logo and the TAKI artwork today? Has a trademark search been made?"],
    },
    {
      heading: "Services of others",
      body: ["The service depends on other companies, for example for hosting, database, email and exchange rates. The Privacy Policy names them. Your broker, your prop firm and MetaTrader 5 are separate from us and have their own terms, which you must follow."],
    },
    {
      heading: "Availability and public testing",
      body: [
        "The service is being tested and is free of charge. Usage limits apply. Functions can change, stop working or be removed, and the service can be interrupted for maintenance or for reasons outside our control. We do not promise a certain availability.",
        "Keep your own copies of records you cannot do without. You will not be charged without your separate, explicit agreement.",
        "Free testing is not a permanent free plan. If paid plans are introduced later, a trial of 14 days is planned and no permanent free plan. The Future Subscription Terms describe these plans, which are not decided.",
      ],
      review: ["Which notice should apply before the test or the service ends?"],
    },
    {
      heading: "Export and deletion",
      body: ["In Settings you can download your records as one file. Images are listed there by name and are saved one by one from the app. You can also delete your account, which cannot be undone. The Data Retention and Deletion Policy explains what is removed and what remains."],
    },
    {
      heading: "Suspension and termination",
      body: [
        "You can stop using the service or delete your account at any time.",
        "We may limit, suspend or close an account that breaks these terms, endangers other users or the service, or must be closed by law. Where the law and security allow it, we tell you the reason, give you the opportunity to answer and let you export your records first.",
      ],
      review: ["Which notice period and which appeal procedure are fair and practicable? Suspension is a manual step today; the app has no function for it."],
    },
    {
      heading: "Responsibility and liability",
      body: [
        "We work to keep the service correct, secure and available, but it is provided as it is, without a promise that it is free of errors or fits a particular purpose.",
        "As far as the law allows, we are not responsible for trading losses, lost profit, decisions made on the basis of the figures, or events outside our reasonable control. Nothing in these terms excludes a right or a liability that the law does not allow us to exclude, including consumer rights.",
      ],
      review: ["Is this limitation enforceable against consumers in the Philippines? Is an amount limit advisable?"],
    },
    {
      heading: "Changes to these terms",
      body: ["Every version has an identifier. If a change matters to your rights or duties, the app shows you the new version and asks for your agreement again before you continue. If you refuse, your workspace stays closed, and the same page lets you download your records and delete your account."],
      review: ["How long before it applies must a material change be announced?"],
    },
    {
      heading: "Complaints, law and disputes",
      body: [
        `Please write to ${email} first, and we will try to settle the matter with you.`,
        `The operator is in the ${OPERATOR.country}. The applicable law, the competent courts and any other way of settling disputes will be stated here after legal review. Mandatory consumer rights of the country where you live are not affected.`,
      ],
      review: ["Choice of law, venue, and whether mediation or arbitration should be offered.", "The time limit for answering complaints. RA 11967, section 24, treats an internal complaint as exhausted after seven calendar days."],
    },
    { heading: "Contact", body: [`Questions about these terms and support: ${email}.`] },
  ],

  privacy: [
    {
      heading: "Who is responsible",
      body: [`This policy explains how GoTradeBuddies handles personal data. ${operator}`, `Privacy questions and requests: ${email}.`],
      review: ["Name and contact details of the personal information controller (RA 10173, section 16(b)(6)).", "Who is the person accountable for compliance (section 21(b))? None has been named.", "Must the data processing systems be registered with the National Privacy Commission, or is a sworn declaration needed (NPC Circular 2022-04)?"],
    },
    {
      heading: "What we collect",
      body: [
        {
          head: ["Category", "What it contains", "Where it comes from"],
          rows: [
            ["Account", "Name, email address, and a protected form of your password that we cannot read", "You, when you register"],
            ["Profile (optional)", "Username, display name, short biography, country, trading style, time zone, photo, and how you heard about us", "You"],
            ["Trading accounts", "Broker or prop firm, account number, server, currency, account type, balance, equity and margin", "You, an imported report or synchronization"],
            ["Trades and orders", "Deals, positions and pending orders with prices, times, volumes, costs and results", "An imported report or synchronization"],
            ["Financial records", "Expenses, payouts, deposits, withdrawals and goals", "You, an imported report or synchronization"],
            ["Journal", "Notes, lessons, strategies and risk remarks", "You"],
            ["Files", "Screenshots, certificates, receipts and other images or PDF files", "You, or automatic screenshots if you switched them on"],
            ["Connector", "Which connector belongs to which account, its state and the times of its messages, and technical details of the MT5 terminal", "GoTradeBuddies Connector"],
            ["Sessions", "The name of your browser and system, such as \"Chrome on Windows\", and when a session began and was last used", "Your browser"],
            ["Security and activity records", "Important changes in your workspace with their time, and short-lived counters that limit misuse. The counters hold scrambled keys, not your address", "The service"],
            ["Consent records", "The document, its version, your answer and the time", "You"],
          ],
        },
        "Our sign-in and hosting providers also process network (IP) addresses and browser details in their own logs.",
        "We do not ask for your date of birth, a government identity number, payment card details, the location of your device or your broker or MT5 password. An imported MT5 report can show the account holder's name. We do not store that name or the report itself, only the records read from it.",
        "Notes and files can contain anything you put into them. Please leave out sensitive information, such as health details or government numbers, about yourself or others.",
      ],
      review: ["Can any of this be sensitive personal information under RA 10173, section 3(l), for example a certificate or receipt that shows a government number?"],
    },
    {
      heading: "Why we use it",
      body: [
        {
          head: ["Purpose", "Proposed basis, for legal review"],
          rows: [
            ["Creating your account and running your workspace: storing, calculating, reporting and exporting your records", "Needed for the service you asked for"],
            ["Messages about your account, such as confirmation and password links", "Needed for the service you asked for"],
            ["Reading MT5 accounts through the connector", "Your separate consent, which you can withdraw"],
            ["Automatic screenshots", "Your separate consent for each account, which you can withdraw"],
            ["News by email", "Your optional consent, which you can withdraw. No news is sent today"],
            ["Protecting accounts, preventing misuse, finding faults and keeping backups", "Legitimate interest in a secure and reliable service"],
            ["Answering lawful requests and keeping records that the law requires", "Legal obligation"],
          ],
        },
        "Reading this policy is not a consent to everything in it. Where we rely on your consent, we ask for it separately.",
        "We do not sell your data, show advertising, make decisions about you by automated means alone or use your records to train artificial intelligence models.",
      ],
      review: ["Confirm the basis for each purpose (RA 10173, section 12; NPC Circulars 2023-04 and 2023-07). A legitimate interest needs a documented assessment; none exists yet.", "Registration asks for a separate \"data processing\" agreement as well. Should it stay, or is it unnecessary where the contract is the basis?"],
    },
    {
      heading: "Who handles it for us",
      body: [
        {
          head: ["Provider", "Task", "What it handles"],
          rows: [
            ["Supabase", "Database, sign-in and private file storage", "Your account, records and files"],
            ["Vercel", "Hosting of the web application", "Everything your browser and the connector exchange with the service, and access logs"],
            ["Google (Gmail)", "Sending account messages", "Your email address and the content of the message"],
            ["Cloudflare (Turnstile)", "Checking that a person is using the sign-in and registration forms, while this check is switched on", "Network address and browser signals"],
            ["Frankfurter", "Exchange rates", "Currency codes and dates only, nothing about you"],
          ],
        },
      ],
      review: ["Which data processing agreements have been concluded with these providers (RA 10173, sections 14 and 21)?"],
    },
    {
      heading: "When we disclose it",
      body: ["Other users cannot open your workspace, and there are no public profiles or rankings. The people who operate the service can technically reach stored data. They may do so only to run, repair or secure the service, to help you when you ask, or when the law requires it. We disclose data to authorities only when we are legally obliged to. If the service passes to another operator, you will be told beforehand."],
    },
    {
      heading: "Processing in other countries",
      body: [`Records and files are stored in Ireland, and the application runs there. The providers named above may process data in other countries as well, including the United States. If you live in the ${OPERATOR.country} or elsewhere outside Ireland, your data is therefore transferred abroad. The operator remains responsible for it.`, "Encrypted backup copies are kept apart from the main database: in a second storage project at Supabase and on a computer of the operator."],
      review: ["Which safeguards are needed for the transfer, and does the GDPR apply because data is stored in the EU or because EU residents may register?", "Is the description of the backup locations sufficient?"],
    },
    {
      heading: "How long we keep it",
      body: ["Your records stay until you delete them or your account. There is no automatic deletion of trading records today. Encrypted backups made before a deletion still contain the deleted data until those backups are removed, and there is no fixed date for that yet. Details are in the Data Retention and Deletion Policy."],
      review: ["RA 10173, section 16(b)(7), requires the storage period to be stated. A backup period must be decided before approval."],
    },
    {
      heading: "Your rights",
      body: [
        "Under the Philippine Data Privacy Act you have the right to be informed, to have access to your data, to object, to have wrong data corrected, to have data blocked or erased under the conditions of the law, to receive a copy in a common electronic format, to claim damages, and to complain to the National Privacy Commission. The law of your own country may give you further rights.",
        { list: ["Correct your profile: Settings, Profile.", "Download your records: Settings, Privacy and data.", "Withdraw the MT5 or news consent: Settings, Privacy and data. Withdrawing the MT5 consent disconnects every connector.", "Withdraw the screenshot consent: in the settings of the MT5 account.", "Delete your account: Settings, Privacy and data."] },
        `For anything else write to ${email}. We may have to check that the request comes from you. We never ask for your password.`,
      ],
      review: ["Time limit for answering requests, and how identity is checked."],
    },
    {
      heading: "How we protect it",
      body: [
        "Connections are encrypted, files are private, each workspace is separated from the others in the application and in the database, passwords are stored only in protected form, and backups are encrypted. You can see and end your sessions.",
        "No service is completely secure. Sign-in with a second factor is not available yet. Uploaded files are checked for type and size, not for malware. If a breach affects your data, we will inform you and the National Privacy Commission as the law requires.",
      ],
      review: ["A written breach response procedure is missing (RA 10173, section 20(f), and the Commission's rules on breach management)."],
    },
    {
      heading: "Children",
      body: ["The service is meant for people aged 18 or older. If you believe that a younger person has registered, write to us and we will look into it."],
    },
    {
      heading: "Cookies",
      body: ["We use only cookies and browser storage that the service needs. The Cookie Policy lists them. There are no advertising or analytics trackers."],
    },
    {
      heading: "Changes to this policy",
      body: ["Every version has an identifier. If a change matters, the app shows you the new version before you continue. If you refuse it, the same page lets you download your records and delete your account."],
    },
    { heading: "Contact and complaints", body: [`Write to ${email}. You can also complain to the National Privacy Commission of the Philippines, privacy.gov.ph, or to the authority of the country where you live.`] },
  ],

  disclaimer: [
    {
      heading: "Information, not advice",
      body: ["GoTradeBuddies shows analytics of records that you enter, import or synchronize. They are information about the past. Nothing in the service is financial, investment, legal or tax advice, a recommendation to buy or sell, or a promise of a result."],
      review: ["Does any function, such as goals, forecasts or strategy figures, come near \"investment adviser\" in RA 11765, section 7, once the service is paid?"],
    },
    {
      heading: "The risk of trading",
      body: ["Trading foreign exchange, contracts for difference and other leveraged products carries a high risk. You can lose all the money you put in. Trade only with money you can afford to lose, and ask a licensed professional if you are unsure."],
    },
    {
      heading: "The past does not predict the future",
      body: ["Past performance does not guarantee future results. Win rates, averages, goals and forecasts are calculated from earlier records and can be wrong about what comes next. Results of demo accounts and prop firm challenges can differ from results with real money."],
    },
    {
      heading: "Records can be wrong or late",
      body: [{ list: [
        "Imported and synchronized records can contain errors, gaps or delays.",
        "Live figures can be stale. The app marks figures as old or an account as offline when no new message arrives, but that takes some time.",
        "Amounts in another currency use reference exchange rates or rates you entered, not the rate of your broker.",
        "Trading days follow Philippine time (Asia/Manila) for every user, so a daily figure can differ from your broker's.",
      ] }],
    },
    {
      heading: "Your broker's records decide",
      body: ["For balances, trades, costs and payouts, the records of your broker or prop firm are authoritative. If they differ from GoTradeBuddies, rely on them. Reports from GoTradeBuddies are not independently verified and are not audited accounts, official statements or tax documents."],
    },
    {
      heading: "No trades through GoTradeBuddies",
      body: ["GoTradeBuddies does not place, change or close trades. The existing connector only reads. Do not use the service to monitor a position that needs immediate action: use your trading terminal."],
    },
    {
      heading: "Your decisions",
      body: ["You alone decide whether and how to trade, and you are responsible for your decisions and for following the rules of your broker or prop firm."],
    },
    { heading: "Contact", body: [`Questions about this disclaimer: ${email}.`] },
  ],

  connector: [
    {
      heading: "What the connector is",
      body: [
        "GoTradeBuddies Connector is an optional program for Windows that belongs to GoTradeBuddies. It reads MetaTrader 5 accounts that are open and signed in on your computer and sends their data to your workspace.",
        "GoTradeBuddies is not affiliated with, endorsed by or sponsored by MetaQuotes, any broker or any prop firm. MetaTrader is a name of its owner.",
      ],
    },
    {
      heading: "Read-only",
      body: ["The connector does not place, change or close trades or orders, and it never asks for, reads or stores your MT5 password. You sign in to MT5 yourself."],
    },
    {
      heading: "What it reads",
      body: [{ list: [
        "Account number, broker, server, currency and account type.",
        "Balance, equity, margin and floating result.",
        "Open positions and pending orders.",
        "The history of deals, with prices, times, volumes and costs.",
        "The state and version of the terminal.",
      ] }],
    },
    {
      heading: "Your authorization",
      body: [
        "Synchronization starts only after you agreed to it and authorized the connector for the accounts you chose, with a connection code or in your browser. Connect only accounts that you own or may use.",
        "On your computer the connector keeps its access key for each account, its settings and a log. Anyone who controls your Windows user could use them, so protect your computer.",
      ],
    },
    {
      heading: "Pause, resume and disconnect",
      body: ["You can pause and resume an account in the connector. You can disconnect a device in the connector or in the app, which ends its access. Withdrawing the MT5 consent in Settings disconnects all of them. Records already synchronized stay until you delete them."],
    },
    {
      heading: "Offline and late data",
      body: ["Synchronization needs a running computer, a signed-in MT5 terminal, the connector and an internet connection. Without one of them the account appears offline and its figures are old. When everything runs again, the connector catches up as far as MT5 still offers the history."],
    },
    {
      heading: "Rules of your broker",
      body: ["Some brokers and prop firms restrict connected software, Expert Advisors or shared access. Check their rules before you connect an account. You are responsible for following them. We cannot say whether your broker permits the connector."],
      review: ["Do the licence terms of MetaTrader 5 and of its Python package allow this use in a public, later paid, service?"],
    },
    {
      heading: "Automatic screenshots",
      body: [
        "Automatic screenshots are a separate option, off for every account until you switch it on and agree for that account. A small Expert Advisor inside MT5 then saves a picture of the chart when a trade opens or closes, as you choose, and the connector sends it to your private workspace.",
        "The Expert Advisor cannot trade, but it is still an Expert Advisor. The option does not work where Expert Advisors are disabled or not permitted, and you must not switch it on there. By agreeing you confirm that your broker or prop firm permits it for that account.",
        "A picture shows whatever is on the chart, including notes and indicators. You can switch the option off for each account at any time. Pictures already saved stay until you delete them.",
      ],
    },
    {
      heading: "Updates",
      body: ["The connector can look for a newer version and checks that an update was signed by the publisher before it is installed. The installer has no Windows publisher certificate yet, so Windows may warn you. Download it only from GoTradeBuddies. An old version can stop working when the service changes."],
    },
    {
      heading: "Technical limits",
      body: ["The connector runs on 64-bit Windows 10 or 11 with MetaTrader 5. The number of accounts, the size and the frequency of messages are limited. Not every broker supplies every detail, so some values can be missing."],
    },
    { heading: "Contact", body: [`Questions about the connector: ${email}. Never send us a password or a connection code.`] },
  ],

  "acceptable-use": [
    {
      heading: "What is not allowed",
      body: [{ list: [
        "Fraud, or using reports, certificates or figures to deceive others, for example with invented results.",
        "Pretending to be another person, a broker, a prop firm or GoTradeBuddies.",
        "Using an account, an MT5 login or a device without permission of its owner.",
        "Trying to open, change or find out about the workspace of another user.",
        "Uploading malware, files made to cause harm, or content that is illegal.",
        "Uploading content that infringes copyright, trademarks or the privacy of others.",
        "Sending invented or excessive synchronization messages, or using a changed connector to get around its checks.",
        "Getting around usage limits, for example with several accounts, scripts or shared access.",
        "Overloading, scanning or attacking the service, or copying it in bulk.",
      ] }],
    },
    {
      heading: "Reporting a weakness",
      body: [`If you find a security problem, write to ${email} and give us time to correct it. Do not open, change or publish the data of others.`],
      review: ["Should good-faith security research get an explicit promise not to take legal action?"],
    },
    {
      heading: "Safeguards that exist today",
      body: [{ list: [
        "Every workspace is separated from the others in the application and in the database.",
        "Sign-in attempts, messages, uploads, imports and synchronization are limited.",
        "Uploads are checked for type, size and content format, and storage is limited.",
        "Each connector has its own access, which can be revoked.",
        "Important changes in a workspace are recorded.",
      ] }],
    },
    {
      heading: "What does not exist yet",
      body: ["There is no malware scan of uploads, no function in the app for reporting content or users, and no team that reviews content. Workspaces are private, and we do not look through them routinely. If such functions are added, this policy will change first."],
    },
    {
      heading: "What happens after a violation",
      body: [
        "We look at the case and choose the mildest step that solves the problem: a message, a limit, the disconnection of a connector, a suspension or, in serious cases, closing the account. These steps are decided by a person, not automatically. Automatic limits only slow down or refuse single requests.",
        "Where the law and security allow it, we tell you the reason and let you answer and export your records. If there is an immediate danger for others, we may act first and explain afterwards.",
        `You can object by writing to ${email}.`,
      ],
      review: ["Notice, time limits and an appeal procedure. Suspension is not a function of the app today."],
    },
  ],

  cookies: [
    {
      heading: "In short",
      body: ["GoTradeBuddies uses only cookies and browser storage that sign-in and your settings need. There are no advertising cookies, no analytics and no tracking across websites, so there is no cookie banner."],
      review: ["Is a notice without a banner sufficient while only necessary storage is used, also for visitors from the EU?"],
    },
    {
      heading: "Cookies for sign-in",
      body: [
        {
          head: ["Cookie", "Purpose", "Kept"],
          rows: [
            ["__Host-tradeaxis (sometimes in numbered parts)", "Keeps you signed in. Scripts in the page cannot read it", "Until you sign out, or 30 days without a visit"],
            ["__Host-tradeaxis…-code-verifier", "Makes sure that a sign-in or recovery link is used in the browser that asked for it", "Until the link is used, at most 30 days"],
            ["tradeaxis-asked", "Remembers in scrambled form that this browser asked for a sign-in message", "One hour"],
          ],
        },
        "Without these cookies you cannot sign in. The names come from an earlier name of the project.",
      ],
    },
    {
      heading: "Settings in your browser",
      body: [
        "These entries are kept in the local storage of your browser and are not sent to us.",
        {
          head: ["Entry", "Purpose"],
          rows: [
            ["tradeaxis.theme", "Light or dark theme"],
            ["tradeaxis.sidebar-collapsed", "Whether the side menu is folded"],
            ["tradeaxis.calendar-result", "How results are shown in the calendar"],
            ["tradeaxis.finance-type", "The last chosen type of financial record"],
            ["tradeaxis.connector.installed", "Whether the connector was authorized from this browser"],
            ["tradeaxis-files-tidied", "That unfinished uploads were checked. Removed when the tab is closed"],
          ],
        },
      ],
    },
    {
      heading: "Cloudflare Turnstile",
      body: ["When the check against automated sign-ups is switched on, the sign-in, registration and recovery forms load a component of Cloudflare. Cloudflare may set or read what its check needs under its own privacy terms. It is not loaded inside your workspace."],
    },
    {
      heading: "Your choices",
      body: ["You can delete cookies and stored entries in your browser at any time. You are then signed out, and your display settings return to their defaults. If we ever want to use storage that is not necessary, we will ask you first and update this policy."],
    },
    { heading: "Contact", body: [`Questions about cookies: ${email}.`] },
  ],

  retention: [
    {
      heading: "What applies today",
      body: [
        {
          head: ["Data", "Kept"],
          rows: [
            ["Trades, deals, balances, financial records and detailed account history", "Until you delete them or your account, as far as the app lets you delete a single record. Nothing is removed automatically"],
            ["Journal notes and strategies", "Until you delete them or your account"],
            ["Screenshots, certificates and other files", "Until you delete them or your account. A deleted file is removed from the storage as well"],
            ["Automatic screenshots waiting to be saved", "At most 30 days, then they are discarded"],
            ["Profile and settings", "Until you change them or delete your account"],
            ["Consent records", "Until you delete your account. An answer is never overwritten: a new one is added"],
            ["Sessions", "Ended sessions are removed after about a day, unused ones after about 90 days, when you next use the service"],
            ["Connected devices", "Until you delete your account. A revoked device has no access"],
            ["Activity records of your workspace", "Until you delete your account"],
            ["Counters against misuse", "For a short time. They contain scrambled keys and no address"],
            ["Logs of our providers", "For the periods that the providers set"],
          ],
        },
      ],
      review: ["Is keeping activity and consent records only until account deletion enough to defend claims, or must some be kept longer?"],
    },
    {
      heading: "Deleting your account",
      body: [
        "You delete your account in Settings with your password and a typed confirmation. It cannot be undone, so export your records first.",
        { list: ["All connectors lose their access.", "Your private files are removed from the storage. If one cannot be removed, the deletion stops and you can repeat it.", "Then your records, workspace, profile, consent records and sign-in are deleted together."] },
        "One entry stays: a scrambled identifier, three counts and the time. It proves that a deletion took place and contains neither your name nor your email address.",
      ],
    },
    {
      heading: "Backups",
      body: ["We make encrypted backups to recover from faults. They are not opened to look at single users. A backup made before you deleted something still contains it. Backups are currently made by hand and are not removed on a schedule, so we cannot name a date by which deleted data has left every backup. If a backup has to be restored, deletions made after it must be repeated."],
      review: ["Decide the backup period. Proposal: 7 daily, 5 weekly and 12 monthly backups, so at most about 12 months. It is not active.", "Repeating deletions after a restore is a manual step. Is a written procedure needed?"],
    },
    {
      heading: "Exporting your records",
      body: [`Settings, Privacy and data offers one file with your profile, records, consent answers and activity records in a common format (JSON). It leaves out access keys and storage addresses. Images and PDF files are listed by name and are saved from the app. You can ask for the file at any time, within a limit of a few exports an hour. If you cannot sign in, write to ${email}.`],
    },
    {
      heading: "Proposed, not active",
      body: [
        "The following exists only as a proposal or as a function that is switched off. It will not start without a decision and an updated policy.",
        {
          head: ["Proposal", "State"],
          rows: [
            ["Reducing detailed account snapshots to hourly summaries after 7 days and to daily ones after 90 days", "Built, switched off. The current decision is to keep all history"],
            ["Automatic removal of unfinished uploads and stored files without a record", "Built, switched off"],
            ["Fixed periods for daily, weekly and monthly backups", "Proposed"],
          ],
        },
      ],
    },
    {
      heading: "Exceptions",
      body: ["The law, a legal claim or an official order can require us to keep certain data longer. We then keep only what is needed, for as long as it is needed."],
      review: ["Which statutory periods apply, in particular for invoices and tax records once the service is paid?"],
    },
    { heading: "Contact", body: [`Questions about retention and deletion: ${email}.`] },
  ],

  subscription: [
    {
      heading: "Nothing is sold today",
      body: ["GoTradeBuddies has no subscription, no payment function and no trial. Every available function is free during public testing. This text only prepares later terms. It is not an offer, and plans, functions, prices and dates can change or never be introduced."],
    },
    {
      heading: "Planned plans",
      body: ["Three paid plans are being considered: Essential, Advanced and Pro. No permanent free plan is planned. They would differ in the number of connected MT5 accounts, the frequency of synchronization, the depth of analytics and the storage. Security, privacy, export and account deletion would be the same in every plan. Prices and exact limits would be shown before any order."],
      review: ["Planned amounts and limits are in the review package. Prices must be shown as the law requires (RA 7394, article 81; RA 11967, section 23(a)), including taxes."],
    },
    {
      heading: "Trial",
      body: ["A free trial of 14 days is planned, once for each person. It would not turn into a paid subscription by itself: a charge would need your explicit agreement."],
    },
    {
      heading: "Start and renewal",
      body: ["A paid plan would begin when you confirm an order that shows the price, the period and the renewal, and when the payment is accepted. If it renews automatically, that would be stated before the order, and you could switch it off."],
      review: ["Rules for automatic renewal and reminders. Which payment provider, and who issues the invoice?"],
    },
    {
      heading: "Cancellation",
      body: ["You could cancel at any time in the app. The plan would then run until the end of the paid period and not renew."],
    },
    {
      heading: "Refunds",
      body: ["No refund policy has been decided. It must be approved before the first sale. Rights that the law gives consumers would apply in any case."],
      review: ["Refund policy, a possible right of withdrawal, and treatment of partly used periods."],
    },
    {
      heading: "Changes of prices and plans",
      body: ["A changed price or a reduced plan would apply only from a later period, after a notice in good time, and you could cancel before."],
      review: ["Length of the notice."],
    },
    {
      heading: "Failed and disputed payments",
      body: ["If a payment failed, we would tell you and give you time to correct it before the plan changes. Questions about a charge would go to our contact address first. Your right to turn to your payment provider or an authority would remain."],
    },
    {
      heading: "After a plan ends",
      body: ["After the trial or a paid plan, synchronization and the dashboard tools would pause until you choose a plan. Existing records would be kept. Signing in, the privacy settings, the export of your data and the deletion of your account would stay available."],
    },
    { heading: "Contact", body: [`Questions: ${email}.`] },
  ],
};
