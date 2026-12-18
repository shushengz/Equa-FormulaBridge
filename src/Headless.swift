import AppKit
import WebKit

/// `equa` command line: runs the same page as the app in a hidden web view.
@MainActor final class Headless:NSObject,WKNavigationDelegate {
    static let commands:Set<String>=["docx","check","copy","rtf","help","--help","-h","version","--version"]
    static func wants(_ argv:[String])->Bool { argv.count>1 && commands.contains(argv[1]) }
    static let usage="""
    用法：
      equa docx <输入.docx> [-o <输出.docx>] [-f] [--word]   把文中的 $…$ LaTeX 和 Word 公式转为 MathType
      equa check <LaTeX>… | -                       只校验公式（- 表示从标准输入逐行读取）
      equa copy <LaTeX> [--word]                    把一个公式放到剪贴板，默认给 WPS 粘贴
      equa rtf <LaTeX> [-o <文件.rtf>] [--word]              输出单个公式的 RTF
      --word  使用 Word 兼容的矢量预览，默认使用 WPS 高清预览
      equa help | version
    """
    /// The AI guide shipped in the bundle (skills/equa/SKILL.md without its front matter).
    static var guide:String {
        guard let url=Bundle.main.url(forResource:"SKILL",withExtension:"md"),
              let text=try? String(contentsOf:url,encoding:.utf8) else {return usage}
        if text.hasPrefix("---"),let end=text.range(of:"\n---\n",range:text.index(text.startIndex,offsetBy:3)..<text.endIndex) {
            return String(text[end.upperBound...]).trimmingCharacters(in:.whitespacesAndNewlines)
        }
        return text
    }
    let args:[String]
    var web:WKWebView!
    init(_ argv:[String]){args=Array(argv.dropFirst())}

    func out(_ s:String){FileHandle.standardOutput.write(Data((s+"\n").utf8))}
    func err(_ s:String){FileHandle.standardError.write(Data((s+"\n").utf8))}
    func finish(_ code:Int32)->Never{exit(code)}
    func fail(_ s:String)->Never{err("错误："+s);finish(1)}

    func start(){
        switch args[0] {
        case "help","--help","-h": out(Self.usage+"\n\n"+Self.guide);finish(0)
        case "version","--version": out("equa "+((Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "?"));finish(0)
        default: break
        }
        guard let url=Bundle.main.url(forResource:"index",withExtension:"html") else {fail("找不到 index.html，请从 Equa.app 运行")}
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        web=WKWebView(frame:NSRect(x:0,y:0,width:1000,height:700),configuration:config)
        web.navigationDelegate=self
        web.loadFileURL(url,allowingReadAccessTo:url)
        DispatchQueue.main.asyncAfter(deadline:.now()+300){ [self] in fail("处理超时") }
    }
    func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){ run() }
    func webView(_ webView:WKWebView,didFail navigation:WKNavigation!,withError error:Error){ fail(error.localizedDescription) }

    /// Pass the preview choice to both clipboard and file export.
    func call(_ name:String,_ arg:Any,_ done:@escaping (Any)->Void){
        let quality = args.contains("--word") ? "vector" : "hd"
        web.callAsyncJavaScript("return await equaCLI.\(name)(arg, quality)",arguments:["arg":arg,"quality":quality],in:nil,in:.page){ [self] result in
            switch result {
            case .success(let value):
                guard let s=value as? String,let json=try? JSONSerialization.jsonObject(with:Data(s.utf8)) else {fail("内部错误：无法解析结果")}
                done(json)
            case .failure(let e):
                let ns=e as NSError
                fail((ns.userInfo["WKJavaScriptExceptionMessage"] as? String).map{$0.replacingOccurrences(of:"Error: ",with:"")} ?? ns.localizedDescription)
            }
        }
    }
    /// Positional arguments, plus the value of -o and the presence of flags.
    func parse()->(rest:[String],output:String?,flags:Set<String>){
        var rest:[String]=[],output:String?,flags=Set<String>()
        var i=1
        while i<args.count {
            let a=args[i]
            if a=="-o"||a=="--output" {
                guard i+1<args.count else {fail("-o 后面需要文件名")}
                output=args[i+1];i+=2;continue
            }
            if a.hasPrefix("--")||a=="-f" {flags.insert(a)} else {rest.append(a)}
            i+=1
        }
        return (rest,output,flags)
    }
    func write(_ data:Data,to path:String,force:Bool){
        do{ try data.write(to:URL(fileURLWithPath:path),options:force ? .atomic : .withoutOverwriting) }
        catch{ fail(force ? "无法写入 \(path)" : "\(path) 已存在或不可写，换个文件名或加 -f 覆盖") }
    }
    func run(){
        let (rest,output,flags)=parse()
        let force=flags.contains("-f")||flags.contains("--force")
        switch args[0] {
        case "docx":
            guard let input=rest.first else {fail("请给出 .docx 文件")}
            let url=URL(fileURLWithPath:input)
            guard let data=try? Data(contentsOf:url) else {fail("无法读取 \(input)")}
            guard data.count<=80*1024*1024 else {fail("文件超过 80 MB")}
            let target=output ?? url.deletingPathExtension().path+"-MathType.docx"
            call("docx",data.base64EncodedString()){ [self] json in
                guard let r=json as? [String:Any],let b64=r["data"] as? String,let file=Data(base64Encoded:b64) else {fail("内部错误")}
                write(file,to:target,force:force)
                let failed=r["failed"] as? [[String:Any]] ?? []
                for f in failed {
                    err("未转换 #\(f["n"] ?? "?")：\(f["tex"] as? String ?? "") —— \(f["error"] as? String ?? "")")
                }
                let latex=r["latex"] as? Int ?? 0,word=r["word"] as? Int ?? 0,kept=r["kept"] as? Int ?? 0,skipped=r["skipped"] as? Int ?? 0
                var line="ok → \(target) · LaTeX \(latex) 处、Word 公式 \(word) 处已转为 MathType"
                if kept>0 {line+=" · 原有 MathType \(kept) 处保留"}
                if skipped>0 {line+=" · \(skipped) 处 Word 公式无法识别，保留原样"}
                if !failed.isEmpty {line+=" · \(failed.count) 处未转换"}
                out(line)
                finish(failed.isEmpty ? 0 : 2)
            }
        case "check":
            var list=rest
            if list==["-"] {
                list=[]
                while let line=readLine() { if !line.trimmingCharacters(in:.whitespaces).isEmpty {list.append(line)} }
            }
            guard !list.isEmpty else {fail("请给出要校验的公式")}
            call("check",list){ [self] json in
                let items=json as? [[String:Any]] ?? []
                var bad=0
                for it in items {
                    let tex=it["tex"] as? String ?? "",e=it["error"] as? String ?? ""
                    if e.isEmpty {out("ok   "+tex)} else {bad+=1;out("err  "+tex+" —— "+e)}
                }
                finish(bad==0 ? 0 : 1)
            }
        case "copy","rtf":
            guard rest.count==1,let tex=rest.first else {fail("请给出一个公式，并用单引号括起来")}
            call("payload",tex){ [self] json in
                guard let p=json as? [String:Any],let rtf=p["rtf"] as? String,let b64=p["mt"] as? String,
                      let mt=Data(base64Encoded:b64),Clipboard.valid(rtf:rtf,mt:mt) else {fail("未能生成有效的 MathType 对象")}
                if args[0]=="rtf" {
                    if let path=output {write(Data(rtf.utf8),to:path,force:force);out("ok → "+path)} else {out(rtf)}
                    finish(0)
                }
                let wps = !flags.contains("--word")
                guard Clipboard.writeEquation(rtf:rtf,mt:mt,wps:wps) else {fail("写入剪贴板失败")}
                out(wps ? "ok 已复制，可在 WPS 中按 ⌘V 粘贴" : "ok 已复制，可在 Word 中按 ⌘V 粘贴（保留源格式）")
                finish(0)
            }
        default:
            fail("未知命令 \(args[0])")
        }
    }
}
