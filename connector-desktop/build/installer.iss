; GoTradeBuddies Connector installer (Inno Setup 6). Per-user: no administrator rights, nothing outside the user's own folders and registry.
; Build: connector-desktop\build\build.ps1
#ifndef AppVersion
  #error Build with build.ps1: it passes the version of tradeaxis_connector/__init__.py
#endif
#define AppGuid "{0BF9DE1E-6CE9-4E3A-A7CE-119F65092772}"

[Setup]
AppId={{#AppGuid}
AppName=GoTradeBuddies Connector
AppVersion={#AppVersion}
AppPublisher=GoTradeBuddies
DefaultDirName={localappdata}\Programs\TradeAxis Connector
DefaultGroupName=GoTradeBuddies Connector
; The program folder, the data folder, the program file and the startup entry keep the name of earlier versions (docs/design/brand.md).
UsePreviousGroup=no
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\dist
OutputBaseFilename=GoTradeBuddiesConnectorSetup
SetupIconFile=..\assets\icon.ico
UninstallDisplayIcon={app}\TradeAxisConnector.exe
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
; Windows 10 version 1809 or later, and Windows 11.
MinVersion=10.0.17763
#ifdef Sign
; Authenticode (docs/backend/code-signing.md): Setup and its uninstaller, by the tool that build.ps1 names.
SignTool=release
SignedUninstaller=yes
#endif
ArchitecturesInstallIn64BitMode=x64compatible
VersionInfoVersion={#AppVersion}
SetupMutex=TradeAxisConnectorSetup
; Updating: the same AppId installs over the previous version and the user's data stays. Windows' Restart Manager cannot close the
; connector (its window hides to the tray, its workers have no window), so [Code] closes it: see StopConnector.
CloseApplications=no
RestartApplications=no
; A fresh uninstall log each time: the log of 1.0.0 and 1.1.0 would delete the whole data folder, with the MT5 terminals set up in it.
UninstallLogMode=overwrite

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: checkedonce; Check: IsFirstInstall
Name: "startup"; Description: "Start GoTradeBuddies Connector with Windows (runs in the tray)"; Flags: unchecked; Check: IsFirstInstall

[Files]
Source: "..\dist\TradeAxisConnector\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{group}\GoTradeBuddies Connector"; Filename: "{app}\TradeAxisConnector.exe"
Name: "{userdesktop}\GoTradeBuddies Connector"; Filename: "{app}\TradeAxisConnector.exe"; Tasks: desktopicon

[Registry]
; tradeaxis-connector://open, so the "Open GoTradeBuddies Connector" button in GoTradeBuddies starts or shows the app. Per-user, removed on uninstall.
Root: HKCU; Subkey: "Software\Classes\tradeaxis-connector"; ValueType: string; ValueName: ""; ValueData: "URL:GoTradeBuddies Connector"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\tradeaxis-connector"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""
Root: HKCU; Subkey: "Software\Classes\tradeaxis-connector\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\TradeAxisConnector.exe"" ""%1"""
; Start with Windows only when the user ticked it (also switchable later in the app's Settings).
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "TradeAxis Connector"; ValueData: """{app}\TradeAxisConnector.exe"" --background"; Tasks: startup; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueName: "TradeAxis Connector"; Flags: dontcreatekey uninsdeletevalue

[Run]
; After an update [Code] opens the connector again, once its self-test has passed; after a first installation the user chooses.
Filename: "{app}\TradeAxisConnector.exe"; Description: "Open GoTradeBuddies Connector"; Flags: nowait postinstall skipifsilent; Check: OpenAfterwards

[UninstallDelete]
Type: files; Name: "{userdesktop}\TradeAxis Connector.lnk"
Type: files; Name: "{userdesktop}\GoTradeBuddies Connector.lnk"

[Code]
// Closing, replacing and restoring the connector. Only processes whose program file is {app}\TradeAxisConnector.exe are ever closed: never
// MetaTrader 5, never another application. Nothing here touches the user's data folder except the uninstaller, when the user says so.

const
  QuitEvent = 'Local\TradeAxisConnector.Quit';  // tradeaxis_connector/app.py
  AskSeconds = 20;                              // the app gives its workers 8 s
  TestSeconds = 90;                             // the new version's self-test gives up after 75 s
  UninstallKey = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{#AppGuid}_is1';
  RunOnceKey = 'Software\Microsoft\Windows\CurrentVersion\RunOnce';
  RunOnceName = 'TradeAxis Connector Setup';
  WorkerSeconds = 30;                           // a worker of 1.0.0/1.1.0 notices that its app is gone within a step (MT5 or HTTP call)

var
  Running, SetAside, Installed, Broken: Boolean;
  OldName, OldVersion: String;
  Progress: TOutputProgressWizardPage;

function OpenEvent(Access: DWORD; Inherit: BOOL; Name: String): THandle; external 'OpenEventW@kernel32.dll stdcall';
function SetEvent(Event: THandle): BOOL; external 'SetEvent@kernel32.dll stdcall';
function GetTickCount: DWORD; external 'GetTickCount@kernel32.dll stdcall';
function CloseHandle(Handle: THandle): BOOL; external 'CloseHandle@kernel32.dll stdcall';

function RestartParameters: String;
begin
  if WizardSilent and (ExpandConstant('{param:SHOWAPP|0}') <> '1') then Result := '--background' else Result := '';
end;

// An update never goes back to an older version (P2K.9). The same version again is a repair.
function InitializeSetup: Boolean;
var
  Now, Mine: Int64;
begin
  Result := True;
  Running := ExpandConstant('{param:REOPEN|0}') = '1';
  RegQueryStringValue(HKCU, UninstallKey, 'DisplayName', OldName);
  if RegQueryStringValue(HKCU, UninstallKey, 'DisplayVersion', OldVersion) then
    if StrToVersion(OldVersion, Now) and StrToVersion('{#AppVersion}', Mine) then
      if ComparePackedVersion(Now, Mine) > 0 then begin
        Log('Refused: version ' + OldVersion + ' is newer');
        SuppressibleMsgBox('GoTradeBuddies Connector ' + OldVersion + ' is installed, which is newer than {#AppVersion}. Nothing was changed.', mbInformation, MB_OK, IDOK);
        Result := False;
      end;
end;

// How an update ended, for the connector that is opened next (tradeaxis_connector/update.py). One word, nothing about the user.
procedure Tell(Word: String);
begin
  if DirExists(ExpandConstant('{localappdata}\TradeAxis Connector')) then
    SaveStringToFile(ExpandConstant('{localappdata}\TradeAxis Connector\update-result.txt'), Word, False);
end;

// If Windows restarts or Setup is ended half way, this Setup finishes the update at the next sign-in.
procedure FinishLater(On_: Boolean);
var
  Reopen: String;
begin
  if On_ then begin
    if Running then Reopen := '1' else Reopen := '0';
    RegWriteStringValue(HKCU, RunOnceKey, RunOnceName, '"' + ExpandConstant('{srcexe}') + '" /SILENT /SUPPRESSMSGBOXES /NORESTART /REOPEN=' + Reopen);
  end else
    RegDeleteValue(HKCU, RunOnceKey, RunOnceName);
end;

function IsFirstInstall: Boolean;
begin
  Result := not RegKeyExists(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{#AppGuid}_is1');
end;

// The connector's processes: 0 counts them, 1 ends the app itself (not its workers), 2 ends all of them. Returns how many there were.
function Connector(Action: Integer): Integer;
var
  Locator, Service, Items, Item: Variant;
  Pids: array of Integer;
  I, J: Integer;
  Worker: Boolean;
begin
  Result := 0;
  try
    Locator := CreateOleObject('WbemScripting.SWbemLocator');
    Service := Locator.ConnectServer('.', 'root\CIMV2');
    Items := Service.ExecQuery('SELECT * FROM Win32_Process WHERE Name = ''TradeAxisConnector.exe''');
    SetArrayLength(Pids, Items.Count);
    for I := 0 to Items.Count - 1 do begin
      Item := Items.ItemIndex(I);
      Pids[I] := 0;
      if not VarIsNull(Item.ExecutablePath) then
        if CompareText(Item.ExecutablePath, ExpandConstant('{app}\TradeAxisConnector.exe')) = 0 then begin
          Pids[I] := Item.ProcessId;
          Result := Result + 1;
        end;
    end;
    if Action > 0 then
      for I := 0 to Items.Count - 1 do
        if Pids[I] <> 0 then begin
          Item := Items.ItemIndex(I);
          Worker := False;
          for J := 0 to GetArrayLength(Pids) - 1 do
            if Pids[J] = Item.ParentProcessId then Worker := True;
          if (Action = 2) or not Worker then begin
            Log(Format('Ending connector process %d (worker: %d)', [Pids[I], Ord(Worker)]));
            Item.Terminate();
          end;
        end;
  except
    // A process that ended meanwhile, or no WMI: moving the files aside below decides whether they are free.
    Log('Connector processes: ' + GetExceptionMessage);
  end;
end;

function WaitForExit(Seconds: Integer): Boolean;
var
  I: Integer;
begin
  Result := Connector(0) = 0;
  for I := 1 to Seconds * 2 do begin
    if Result then Exit;
    if Progress <> nil then Progress.SetProgress(I, Seconds * 2);
    Sleep(500);
    Result := Connector(0) = 0;
  end;
end;

// Asks the connector to exit (it saves its position in the history and detaches from MT5). Versions before 1.1.1 cannot be asked: their app
// process, which holds no synchronization state, is ended, and their workers then save and stop by themselves.
function StopConnector: Boolean;
var
  Event: THandle;
begin
  Result := Connector(0) = 0;
  if Result then Exit;
  Running := True;
  Event := OpenEvent(2, False, QuitEvent);
  if Event <> 0 then begin
    Log('Asking GoTradeBuddies Connector to exit');
    SetEvent(Event);
    CloseHandle(Event);
    Result := WaitForExit(AskSeconds);
    if Result then begin
      Log('GoTradeBuddies Connector exited by itself');
      Exit;
    end;
  end;
  Log('Closing the app process; its workers stop by themselves');
  Connector(1);
  Result := WaitForExit(WorkerSeconds);
  if not Result then begin
    Connector(2);
    Result := WaitForExit(5);
  end;
end;

// The previous version is moved into {app}\.previous, which Windows allows only when none of its files is in use, and is moved back when the
// installation does not finish.
function MoveAside: Boolean;
var
  App, Prev: String;
begin
  App := ExpandConstant('{app}\');
  Prev := App + '.previous\';
  DelTree(App + '.obsolete', True, True, True);
  if DirExists(Prev) then begin
    // An earlier Setup was ended half way: what is in place now is incomplete, the version set aside is the good one.
    Log('Found a version set aside by an unfinished Setup');
    DelTree(App + 'is-*.tmp', False, True, False);
    Result := DelTree(App + '_internal', True, True, True) or not DirExists(App + '_internal');
    if FileExists(App + 'TradeAxisConnector.exe') then Result := DeleteFile(App + 'TradeAxisConnector.exe') and Result;
    SetAside := Result;
    Exit;
  end;
  Result := True;
  if not DirExists(App + '_internal') then Exit;
  Result := CreateDir(App + '.previous');
  if not Result then Exit;
  Result := RenameFile(App + '_internal', Prev + '_internal');
  if Result and FileExists(App + 'TradeAxisConnector.exe') then begin
    Result := RenameFile(App + 'TradeAxisConnector.exe', Prev + 'TradeAxisConnector.exe');
    if not Result then RenameFile(Prev + '_internal', App + '_internal');
  end;
  if not Result then RemoveDir(App + '.previous');
  SetAside := Result;
  Log(Format('Previous version set aside: %d', [Ord(Result)]));
end;

procedure Restore;
var
  App, Prev: String;
  Code: Integer;
begin
  App := ExpandConstant('{app}\');
  Prev := App + '.previous\';
  if SetAside then begin
    DelTree(App + '_internal', True, True, True);
    DeleteFile(App + 'TradeAxisConnector.exe');
    if RenameFile(Prev + '_internal', App + '_internal') then
      if RenameFile(Prev + 'TradeAxisConnector.exe', App + 'TradeAxisConnector.exe') then RemoveDir(App + '.previous');
    SetAside := False;
    // Windows' list of apps names the version that is really there.
    if OldVersion <> '' then RegWriteStringValue(HKCU, UninstallKey, 'DisplayVersion', OldVersion);
    if OldName <> '' then RegWriteStringValue(HKCU, UninstallKey, 'DisplayName', OldName);
    Log('Previous version restored');
  end;
  // Only a complete version is opened again (a half-removed 1.1.0 has no base_library.zip).
  if Running and FileExists(App + '_internal\base_library.zip') then
    Exec(App + 'TradeAxisConnector.exe', '--background', '', SW_SHOWNORMAL, ewNoWait, Code);
  Running := False;
  FinishLater(False);
end;

// Starts the version just installed once, on its own: it loads every part it needs and a worker process, and says "ok". It sends nothing.
function NewVersionWorks: Boolean;
var
  Answer: String;
  Text: AnsiString;
  Gone, Code: Integer;
  Began: DWORD;
begin
  Result := False;
  Answer := ExpandConstant('{tmp}\self-test.txt');
  DeleteFile(Answer);
  if not Exec(ExpandConstant('{app}\TradeAxisConnector.exe'), '--self-test "' + Answer + '"', '', SW_SHOWNORMAL, ewNoWait, Code) then Exit;
  Gone := 0;
  Text := '';
  Began := GetTickCount;
  while GetTickCount - Began < TestSeconds * 1000 do begin
    Sleep(500);
    LoadStringFromFile(Answer, Text);
    if (Text = 'ok') or (Text = 'failed') then Break;
    if Connector(0) = 0 then Gone := Gone + 1;
    if Gone >= 4 then Break;  // it ended without an answer
  end;
  Result := Text = 'ok';
  if not WaitForExit(5) then begin
    Connector(2);
    WaitForExit(5);
  end;
  Log(Format('Self-test of the new version: %d', [Ord(Result)]));
end;

procedure InitializeWizard;
begin
  Progress := CreateOutputProgressPage('Closing GoTradeBuddies Connector', 'MetaTrader 5 stays open.');
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Ready: Boolean;
begin
  Result := '';
  repeat
    Progress.SetText('Saving the synchronization position and closing the connector…', '');
    Progress.Show;
    try
      Ready := StopConnector;
      if Ready then begin
        FinishLater(True);
        Ready := MoveAside;
        if not Ready then FinishLater(False);
      end;
    finally
      Progress.Hide;
    end;
    if not Ready then
      if SuppressibleMsgBox('GoTradeBuddies Connector is still open or one of its files is in use, so it was not updated.' + #13#10#13#10 +
          'Right-click its icon near the clock, choose Exit, then click Retry. MetaTrader 5 can stay open.', mbError, MB_RETRYCANCEL, IDCANCEL) = IDCANCEL then begin
        Tell('locked');
        Result := 'Nothing was changed: the previous version is still installed and your connected accounts are kept. ' +
          'Exit GoTradeBuddies Connector from its icon near the clock, then run this Setup again.';
        Exit;
      end;
  until Ready;
end;

// The shortcuts of versions before 1.6.1 carry the former name. Only these two are touched, and only once the new version works.
procedure RenameShortcuts;
var
  Former, Desktop: String;
begin
  Former := ExpandConstant('{userprograms}\TradeAxis Connector');
  DeleteFile(Former + '\TradeAxis Connector.lnk');
  RemoveDir(Former);
  Former := ExpandConstant('{userdesktop}\TradeAxis Connector.lnk');
  Desktop := ExpandConstant('{userdesktop}\GoTradeBuddies Connector.lnk');
  if FileExists(Former) then
    if FileExists(Desktop) then DeleteFile(Former) else RenameFile(Former, Desktop);
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  App: String;
  Code: Integer;
begin
  if CurStep = ssPostInstall then begin
    WizardForm.StatusLabel.Caption := 'Checking that the new version works on this PC…';
    if not NewVersionWorks then begin
      Broken := True;
      Tell('selftest');
      if SetAside then begin
        Restore;
        SuppressibleMsgBox('Version {#AppVersion} could not start on this PC, so version ' + OldVersion + ' was put back. Your accounts and settings are kept.', mbError, MB_OK, IDOK);
      end else begin
        FinishLater(False);
        SuppressibleMsgBox('GoTradeBuddies Connector could not start on this PC. Restart Windows and run this Setup again.', mbError, MB_OK, IDOK);
      end;
      Exit;
    end;
    Installed := True;
    FinishLater(False);
    RenameShortcuts;
    Tell('ok');
    App := ExpandConstant('{app}\');
    if SetAside then
      if RenameFile(App + '.previous', App + '.obsolete') then DelTree(App + '.obsolete', True, True, True);
    if Running then Exec(App + 'TradeAxisConnector.exe', RestartParameters, '', SW_SHOWNORMAL, ewNoWait, Code);
  end;
end;

procedure DeinitializeSetup;
begin
  if not Installed and (SetAside or Running) then Restore;
end;

function OpenAfterwards: Boolean;
begin
  Result := not Running and not Broken;
end;

function GetCustomSetupExitCode: Integer;
begin
  if Broken then Result := 20 else Result := 0;
end;

function UpdateReadyMemo(Space, NewLine, MemoUserInfoInfo, MemoDirInfo, MemoTypeInfo, MemoComponentsInfo, MemoGroupInfo, MemoTasksInfo: String): String;
var
  Old: String;
begin
  if not FileExists(ExpandConstant('{app}\TradeAxisConnector.exe')) then begin
    Result := MemoDirInfo;
    if MemoTasksInfo <> '' then Result := Result + NewLine + NewLine + MemoTasksInfo;
    Exit;
  end;
  if not GetVersionNumbersString(ExpandConstant('{app}\TradeAxisConnector.exe'), Old) then Old := '';
  if Copy(Old, Length(Old) - 1, 2) = '.0' then Old := Copy(Old, 1, Length(Old) - 2);
  Result := 'Update from ' + Old + ' to {#AppVersion}' + NewLine + NewLine;
  if Connector(0) > 0 then
    Result := Result + 'GoTradeBuddies Connector is running. Setup closes it, updates it and opens it again.' + NewLine + NewLine;
  Result := Result + 'MetaTrader 5 stays open.' + NewLine + 'Your connected accounts, synchronization position and settings are kept.';
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if (CurPageID = wpReady) and FileExists(ExpandConstant('{app}\TradeAxisConnector.exe')) then begin
    WizardForm.ReadyLabel.Caption := 'Click Update to continue.';
    WizardForm.NextButton.Caption := '&Update';
  end;
  if (CurPageID = wpFinished) and Broken then
    WizardForm.FinishedLabel.Caption := 'Version {#AppVersion} was not installed. Your accounts and settings are kept.';
  if (CurPageID = wpFinished) and Running then
    WizardForm.FinishedLabel.Caption := 'GoTradeBuddies Connector {#AppVersion} is installed and open again.';
end;

// ---------- uninstall ----------

procedure RemoveUserData;
var
  Data: String;
begin
  // Named items only: MT5 terminals the user set up here (Terminals\) keep their own logins and charts and are never deleted.
  Data := ExpandConstant('{localappdata}\TradeAxis Connector\');
  DelTree(Data + 'accounts', True, True, True);
  DelTree(Data + 'logs', True, True, True);
  DeleteFile(Data + 'update.json');
  DeleteFile(Data + 'settings.json');
  DeleteFile(Data + 'show.flag');
  RemoveDir(ExpandConstant('{localappdata}\TradeAxis Connector'));
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
    while not StopConnector do
      if SuppressibleMsgBox('GoTradeBuddies Connector is still open. Right-click its icon near the clock, choose Exit, then click Retry.',
          mbError, MB_RETRYCANCEL, IDCANCEL) = IDCANCEL then Abort;
  if CurUninstallStep = usPostUninstall then begin
    RegDeleteValue(HKCU, RunOnceKey, RunOnceName);
    // Downloaded installers and the result of the last update are not the user's data.
    DelTree(ExpandConstant('{localappdata}\TradeAxis Connector\updates'), True, True, True);
    DeleteFile(ExpandConstant('{localappdata}\TradeAxis Connector\update-result.txt'));
    DelTree(ExpandConstant('{app}\_internal'), True, True, True);
    DeleteFile(ExpandConstant('{app}\TradeAxisConnector.exe'));
    DelTree(ExpandConstant('{app}\.previous'), True, True, True);
    DelTree(ExpandConstant('{app}\.obsolete'), True, True, True);
    DelTree(ExpandConstant('{app}\is-*.tmp'), False, True, False);
    RemoveDir(ExpandConstant('{app}'));
    if not UninstallSilent then
      if SuppressibleMsgBox('Also remove this PC''s saved connections and settings?' + #13#10#13#10 +
          'Choose No if you plan to install GoTradeBuddies Connector again: your accounts then stay authorized.', mbConfirmation, MB_YESNO or MB_DEFBUTTON2, IDNO) = IDYES then
        RemoveUserData;
  end;
end;
