import AppKit
import WebKit

// Clipboard flavors shared by the app and the command line.
enum Clipboard {
    static let nativeEquation=NSPasteboard.PasteboardType("io.github.equa.mtef5")
    // Written by FormulaBridge 3.x; still read so old copies paste.
    static let legacyEquation=NSPasteboard.PasteboardType("local.formulabridge.mtef5")
    static let rtfTypes:[NSPasteboard.PasteboardType]=[
        .rtf, .init("com.trolltech.anymime.text--rtf"), .init("com.trolltech.anymime.text--richtext")
    ]
    /// Put one MathType object on the general pasteboard.
    /// A public.rtf flavor can be converted to empty plain text by macOS, and
    /// WPS prefers that empty conversion over an object in the Qt flavor, so
    /// WPS gets only the Qt RTF flavor.
    static func writeEquation(rtf:String,mt:Data,wps:Bool)->Bool{
        let item=NSPasteboardItem()
        let data=Data(rtf.utf8)
        let flavor: NSPasteboard.PasteboardType = wps ? .init("com.trolltech.anymime.text--rtf") : .rtf
        item.setData(data,forType:flavor)
        item.setData(mt,forType:nativeEquation)
        let p=NSPasteboard.general
        p.clearContents()
        return p.writeObjects([item]) && p.data(forType:flavor)==data
    }
    /// RTF copied back from WPS can be many megabytes, almost all of it preview
    /// pictures, while the formula itself is a few kilobytes in {\*\objdata …}.
    /// Keep just that group so a large preview never blocks reading the formula.
    /// Returns nil when the RTF holds no object or more than one.
    static func objectOnly(_ rtf:Data)->String?{
        let marker=Data("\\objdata".utf8)
        guard let first=rtf.range(of:marker) else {return nil}
        if rtf.range(of:marker,in:first.upperBound..<rtf.endIndex) != nil {return nil}
        // The hex payload has no braces, so the object ends at the next "}".
        guard let end=rtf[first.upperBound...].firstIndex(of:UInt8(ascii:"}")) else {return nil}
        return "{\\rtf1{\\*"+String(decoding:rtf[first.lowerBound..<end],as:UTF8.self)+"}}"
    }
    static func valid(rtf:String,mt:Data)->Bool{
        rtf.hasPrefix("{\\rtf1") && rtf.contains("\\objclass Equation.DSMT4") && rtf.utf8.count<8000000 && mt.first==5
    }
}

@MainActor extension Bridge {
    func sendToEditor(_ kind:String, _ text:String="") {
        web.callAsyncJavaScript("return window.handleClipboard(kind, text)",arguments:["kind":kind,"text":text],in:nil,in:.page,completionHandler:nil)
    }
    @objc func pasteEditor(){readFormula(force:false)}
    @objc func newFormula(){sendToEditor("new")}
    @objc func copyEquation(){sendToEditor("copy")}
    @objc func copyTex(){sendToEditor("tex")}
    func readFormula(force:Bool){
        let p=NSPasteboard.general
        let types=p.types ?? []
        func binary(_ t:NSPasteboard.PasteboardType,limit:Int=8*1024*1024)->Data?{
            guard types.contains(t),let b=p.data(forType:t),!b.isEmpty,b.count<=limit else{return nil}
            return b
        }
        for t in [Clipboard.nativeEquation,Clipboard.legacyEquation] {
            if let b=binary(t){sendToEditor("mtef",b.base64EncodedString());return}
        }
        for type in Clipboard.rtfTypes + types.filter({ $0.rawValue.lowercased().contains("rich text format") }){
            // WPS adds its own large previews when it copies a formula, so allow big RTF here.
            guard let b=binary(type,limit:128*1024*1024) else {continue}
            if let object=Clipboard.objectOnly(b) {sendToEditor("rtf",object);return}
            if b.range(of:Data("\\objdata".utf8)) != nil {
                sendToEditor("error","一次只能处理一个公式，请单独选中公式再复制。");return
            }
            // Without objdata the formula may survive only inside the WMF preview.
            if b.count<=32*1024*1024 {
                let s=String(decoding:b,as:UTF8.self)
                if s.localizedCaseInsensitiveContains("417070734d464343") {sendToEditor("rtf",s);return}
            }
        }
        for type in types {
            let t=type.rawValue.lowercased()
            guard ["mathtype","mtef","embed source","metafile","wmf","equation native","ole object"].contains(where:t.contains),let b=binary(type) else {continue}
            if b.starts(with:[0xd0,0xcf,0x11,0xe0]){sendToEditor("ole",b.base64EncodedString());return}
            if b.range(of:Data("Design Science, Inc.\0".utf8)) != nil {sendToEditor("wmf",b.base64EncodedString());return}
            if b.first==5 {sendToEditor("mtef",b.base64EncodedString());return}
            if b.starts(with:[28,0]),b.count>28,b[28]==5 {sendToEditor("mtef",b.dropFirst(28).base64EncodedString());return}
        }
        if let value=p.string(forType:.string),!value.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty{
            guard value.utf8.count<=32768 else {sendToEditor("error","内容过长，请只复制一个公式。");return}
            sendToEditor(force ? "latex":"insert",value)
        }else{
            sendToEditor("error","剪贴板没有可读取的公式数据。请在 WPS 中选中公式对象再复制，或粘贴 LaTeX。单独的图片不能还原为原式。")
        }
    }
    func writeFormula(_ info:[String:Any]){
        guard let rtf=info["rtf"] as? String,let encoded=info["mt"] as? String,
              let mt=Data(base64Encoded:encoded),Clipboard.valid(rtf:rtf,mt:mt) else {
            sendToEditor("error","未能生成有效的 MathType 对象。");return
        }
        let wps=info["target"] as? String != "word"
        guard Clipboard.writeEquation(rtf:rtf,mt:mt,wps:wps) else {
            sendToEditor("error","写入剪贴板失败，请重试。");return
        }
        sendToEditor("copied",wps ? "已复制 MathType 公式，可在 WPS 中按 ⌘V 粘贴。" : "已复制公式，请在 Word 中按 ⌘V 并保留源格式。")
    }
    func writeLatex(_ text:String){
        let p=NSPasteboard.general
        p.clearContents()
        if p.setString(text,forType:.string){sendToEditor("copied","已复制 LaTeX 源码。")}
        else{sendToEditor("error","复制 LaTeX 失败。")}
    }
}
