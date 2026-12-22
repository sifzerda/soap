rule Soap_PDF_OpenAction_With_Script {
    strings:
        $header = "%PDF-"
        $action = "/OpenAction"
        $script = "/JavaScript"
    condition:
        $header at 0 and $action and $script
}

rule Soap_PDF_Embedded_File_With_Launch {
    strings:
        $header = "%PDF-"
        $embedded = "/EmbeddedFile"
        $launch = "/Launch"
    condition:
        $header at 0 and $embedded and $launch
}
