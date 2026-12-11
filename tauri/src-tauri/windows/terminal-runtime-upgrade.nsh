!include LogicLib.nsh

!define MIO_RUNTIME_BACKUPS "$INSTDIR\.mio-runtime-upgrade"

!macro MIO_REMOVE_RELEASED_RUNTIME_BACKUPS
  Delete "${MIO_RUNTIME_BACKUPS}\mio*.tmp"
  RMDir "${MIO_RUNTIME_BACKUPS}"
  ClearErrors
!macroend

Function MioFreeRuntimePathForInstall
  Exch $0
  Push $1
  Push $2
  Push $3

  ${IfNot} ${FileExists} "$0"
    Goto done
  ${EndIf}

  System::Call 'kernel32::CreateFileW(w r0, i 0x40000000, i 7, p 0, i 3, i 0, p 0) p .r1 ?e'
  Pop $3
  ${If} $1 != -1
    System::Call 'kernel32::CloseHandle(p r1)'
    Goto done
  ${EndIf}
  ${If} $3 == 2
  ${OrIf} $3 == 3
    Goto done
  ${EndIf}
  ${If} $3 != 32
  ${AndIf} $3 != 33
    Goto failed
  ${EndIf}

  CreateDirectory "${MIO_RUNTIME_BACKUPS}"
  System::Call 'kernel32::GetTempFileNameW(w "${MIO_RUNTIME_BACKUPS}", w "mio", i 0, w .r2) i .r1'
  ${If} $1 == 0
    Goto failed
  ${EndIf}

  ; Keep the mapped image alive and leave a writable copy in case setup is interrupted.
  System::Call 'kernel32::MoveFileExW(w r0, w r2, i 1) i .r1'
  ${If} $1 == 0
    Delete "$2"
    Goto failed
  ${EndIf}
  System::Call 'kernel32::CopyFileW(w r2, w r0, i 1) i .r1 ?e'
  Pop $3
  ${If} $1 == 0
    ${If} $3 != 80
    ${AndIf} $3 != 183
      System::Call 'kernel32::MoveFileExW(w r2, w r0, i 1) i .r1'
    ${EndIf}
    Goto failed
  ${EndIf}
  Goto done

failed:
  DetailPrint "Mio setup could not replace $0."
  MessageBox MB_OK|MB_ICONSTOP "Mio setup could not replace:$\r$\n$0$\r$\n$\r$\nClose Mio terminals and try again." /SD IDOK
  SetErrorLevel 2
  Quit

done:
  Pop $3
  Pop $2
  Pop $1
  Pop $0
FunctionEnd

!macro NSIS_HOOK_PREINSTALL
  ; Tauri's own check normally runs just after this hook.
  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
  !insertmacro MIO_REMOVE_RELEASED_RUNTIME_BACKUPS

  Push "$INSTDIR\miod\windows-process-tree.node"
  Call MioFreeRuntimePathForInstall
  Push "$INSTDIR\miod\windows-security.node"
  Call MioFreeRuntimePathForInstall
  Push "$INSTDIR\miod\node_modules\node-pty\build\Release\conpty.node"
  Call MioFreeRuntimePathForInstall
  Push "$INSTDIR\miod\node_modules\node-pty\build\Release\conpty_console_list.node"
  Call MioFreeRuntimePathForInstall
  Push "$INSTDIR\miod\node_modules\node-pty\build\Release\pty.node"
  Call MioFreeRuntimePathForInstall
  Push "$INSTDIR\miod\node_modules\node-pty\build\Release\winpty-agent.exe"
  Call MioFreeRuntimePathForInstall
  Push "$INSTDIR\miod\node_modules\node-pty\build\Release\winpty.dll"
  Call MioFreeRuntimePathForInstall
  Push "$INSTDIR\miod\node_modules\node-pty\build\Release\conpty\conpty.dll"
  Call MioFreeRuntimePathForInstall
  Push "$INSTDIR\miod\node_modules\node-pty\build\Release\conpty\OpenConsole.exe"
  Call MioFreeRuntimePathForInstall

  Push $0
  Push $1
  FindFirst $0 $1 "$INSTDIR\runtimes\node-*"
  ${While} $1 != ""
    Push "$INSTDIR\runtimes\$1\node.exe"
    Call MioFreeRuntimePathForInstall
    FindNext $0 $1
  ${EndWhile}
  ${If} $0 != ""
    FindClose $0
  ${EndIf}
  Pop $1
  Pop $0
  ClearErrors
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro MIO_REMOVE_RELEASED_RUNTIME_BACKUPS
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro MIO_REMOVE_RELEASED_RUNTIME_BACKUPS
!macroend
