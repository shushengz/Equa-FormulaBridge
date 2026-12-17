import AppKit
import WebKit
import UniformTypeIdentifiers

/// Window chrome colour, matching --bg in index.html.
let chromeColor=NSColor(name:nil){ a in
    a.bestMatch(from:[.darkAqua,.aqua]) == .darkAqua
        ? NSColor(srgbRed:0x1F/255,green:0x1E/255,blue:0x1C/255,alpha:1)
        : NSColor(srgbRed:0xFA/255,green:0xF9/255,blue:0xF5/255,alpha:1)
}

@MainActor final class Bridge:NSObject,NSApplicationDelegate,WKUIDelegate,WKNavigationDelegate,WKScriptMessageHandler,NSWindowDelegate {
    var window:NSWindow!
    var web:WKWebView!
    var dirty=false
    static var supportFolder:URL {
        FileManager.default.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0].appendingPathComponent("Equa",isDirectory:true)
    }
    var historyURL:URL { Self.supportFolder.appendingPathComponent("history.json") }

    func applicationDidFinishLaunching(_ notification:Notification){
        let main=NSMenu()
        func menu(_ title:String,_ entries:[(String,String,String)]){
            let sub=NSMenu(title:title)
            main.addItem(withTitle:title,action:nil,keyEquivalent:"").submenu=sub
            for (name,action,key) in entries {
                if name=="-" {sub.addItem(.separator());continue}
                sub.addItem(withTitle:name,action:NSSelectorFromString(action),keyEquivalent:key)
            }
        }
        menu("易式",[("关于易式","orderFrontStandardAboutPanel:",""),("-","",""),
                    ("安装命令行工具…","installCLI",""),("复制 AI 使用说明","copyAIGuide",""),("-","",""),
                    ("隐藏易式","hide:","h"),("退出易式","terminate:","q")])
        menu("文件",[("新建公式","newFormula","n"),("打开文档…","pickFile","o"),("保存副本…","saveFile","s"),("-","",""),("关闭","performClose:","w")])
        menu("编辑",[("撤销","undo:","z"),("重做","redo:","Z"),("-","",""),("剪切","cut:","x"),("复制","copy:","c"),("粘贴","pasteEditor","v"),("全选","selectAll:","a"),("-","",""),
                    ("复制为 MathType","copyEquation","C"),("复制 LaTeX","copyTex","L")])
        menu("显示",[("显示或隐藏侧栏","toggleSidebar","0")])
        menu("窗口",[("最小化","performMiniaturize:","m"),("缩放","performZoom:","")])
        NSApp.mainMenu=main

        window=NSWindow(contentRect:NSRect(x:0,y:0,width:1120,height:760),styleMask:[.resizable,.titled,.closable,.miniaturizable],backing:.buffered,defer:false)
        window.title="易式"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent=true
        window.backgroundColor=chromeColor
        window.minSize=NSSize(width:880,height:620)
        window.isReleasedWhenClosed=false
        window.delegate=self
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self,name:"bridge")
        web=WKWebView(frame:.zero,configuration:config)
        web.uiDelegate=self
        web.navigationDelegate=self
        web.underPageBackgroundColor=chromeColor
        window.contentView=web
        let url=Bundle.main.url(forResource:"index",withExtension:"html")!
        web.loadFileURL(url,allowingReadAccessTo:url)
        window.center()
        window.setFrameAutosaveName("EquaMain")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
    }
    func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
        let json=(try? String(contentsOf:historyURL,encoding:.utf8)) ?? "[]"
        webView.callAsyncJavaScript("window.loadHistory(json)",arguments:["json":json],in:nil,in:.page,completionHandler:nil)
    }
    @objc func pickFile(){web.evaluateJavaScript("menuOpen()")}
    @objc func saveFile(){web.evaluateJavaScript("menuSave()")}
    @objc func toggleSidebar(){web.evaluateJavaScript("toggleSide()")}
    func alert(_ title:String,_ text:String){
        let a=NSAlert()
        a.messageText=title
        a.informativeText=text
        a.runModal()
    }
    /// Write a small `equa` launcher into /usr/local/bin, or ~/.local/bin when that is not writable.
    @objc func installCLI(){
        guard let exe=Bundle.main.executableURL?.path else {return}
        let quoted="'"+exe.replacingOccurrences(of:"'",with:"'\\''")+"'"
        let script="#!/bin/sh\n# Installed by Equa. Moving Equa.app needs a reinstall from its menu.\nexec \(quoted) \"$@\"\n"
        let fm=FileManager.default
        let local=fm.homeDirectoryForCurrentUser.appendingPathComponent(".local/bin",isDirectory:true)
        for dir in [URL(fileURLWithPath:"/usr/local/bin",isDirectory:true),local] {
            if dir==local {try? fm.createDirectory(at:dir,withIntermediateDirectories:true)}
            guard fm.isWritableFile(atPath:dir.path) else {continue}
            let target=dir.appendingPathComponent("equa")
            do{
                try Data(script.utf8).write(to:target,options:.atomic)
                try fm.setAttributes([.posixPermissions:0o755],ofItemAtPath:target.path)
            }catch{continue}
            var hint="在终端运行 equa help 查看用法。"
            if dir==local {hint+="\n如果提示找不到 equa，请把下面这行加入 ~/.zshrc：\nexport PATH=\"$HOME/.local/bin:$PATH\""}
            alert("已安装命令行工具",target.path+"\n\n"+hint)
            return
        }
        alert("无法安装命令行工具","/usr/local/bin 和 ~/.local/bin 都不可写。")
    }
    @objc func copyAIGuide(){
        let p=NSPasteboard.general
        p.clearContents()
        p.setString(Headless.guide,forType:.string)
        web.evaluateJavaScript("note('已复制 AI 使用说明，可粘贴给 AI 助手')")
    }
    func confirm(_ message:String)->Bool{
        let a=NSAlert()
        a.messageText=message
        a.addButton(withTitle:"取消")
        a.addButton(withTitle:"继续")
        return a.runModal() == .alertSecondButtonReturn
    }
    func windowShouldClose(_ sender:NSWindow)->Bool{
        if dirty && !confirm("有修改尚未导出，确定关闭吗？"){return false}
        dirty=false
        return true
    }
    func applicationShouldTerminate(_ sender:NSApplication)->NSApplication.TerminateReply{
        return dirty && !confirm("有修改尚未导出，确定退出吗？") ? .terminateCancel : .terminateNow
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool{true}
    func webView(_ webView:WKWebView,runJavaScriptConfirmPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(Bool)->Void){completionHandler(confirm(message))}
    func webView(_ webView:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping([URL]?)->Void){
        let panel=NSOpenPanel()
        panel.allowedContentTypes=[UTType(filenameExtension:"docx")!]
        panel.beginSheetModal(for:window){r in completionHandler(r == .OK ? panel.urls:nil)}
    }
    func saveHistory(_ data:String){
        guard data.utf8.count<4_000_000 else {return}
        try? FileManager.default.createDirectory(at:Self.supportFolder,withIntermediateDirectories:true)
        try? Data(data.utf8).write(to:historyURL,options:.atomic)
    }
    func userContentController(_ userContentController:WKUserContentController,didReceive message:WKScriptMessage){
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL==true,
              let dict=message.body as? [String:Any] else{return}
        switch dict["action"] as? String {
        case "dirty":dirty=dict["value"] as? Bool ?? false;window.isDocumentEdited=dirty;return
        case "paste":readFormula(force:true);return
        case "equation":writeFormula(dict);return
        case "latex":if let text=dict["text"] as? String {writeLatex(text)};return
        case "history":if let data=dict["data"] as? String {saveHistory(data)};return
        case "save":break
        default:return
        }
        guard let encoded=dict["data"] as? String,let data=Data(base64Encoded:encoded),let name=dict["name"] as? String else{return}
        let panel=NSSavePanel()
        panel.allowedContentTypes=[UTType(filenameExtension:"docx")!]
        panel.nameFieldStringValue=name
        panel.beginSheetModal(for:window){ [self] r in
            guard r == .OK,let url=panel.url else{web.evaluateJavaScript("saved(false,'已取消导出')");return}
            do{
                try data.write(to:url,options:.withoutOverwriting)
                web.evaluateJavaScript("saved(true,'已保存文档副本')")
                NSWorkspace.shared.activateFileViewerSelecting([url])
            }catch{
                web.evaluateJavaScript("saved(false,'写入失败，请选择可写目录和未使用的文件名。')")
            }
        }
    }
}

MainActor.assumeIsolated {
    let app=NSApplication.shared
    if Headless.wants(CommandLine.arguments) {
        // `equa …` from a terminal: no window, no Dock icon.
        app.setActivationPolicy(.prohibited)
        let cli=Headless(CommandLine.arguments)
        cli.start()
        app.run()
    }else{
        let bridge=Bridge()
        app.setActivationPolicy(.regular)
        app.delegate=bridge
        app.run()
    }
}
