package com.runshang.ops.project;

import java.io.*;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.zip.*;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.TransformerFactory;
import javax.xml.transform.dom.DOMSource;
import javax.xml.transform.stream.StreamResult;
import org.w3c.dom.Element;
import org.w3c.dom.Node;

/** 只读取随应用打包且清除示例数据的模板。业务文字写入文本节点，不作为 XML、路径或公式执行。 */
final class ActivityWordTemplate {
    private static final String WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    private static final String SLOTS = "urn:runshang:activity-word";
    private static final Pattern SLOT = Pattern.compile("\\{\\{([a-zA-Z]+)}}");

    record Block(List<Map<String,Object>> rows) {}

    static byte[] fill(String template, Map<String,Object> values) {
        String location = "/activity-documents/" + template + ".docx";
        try (var source = ActivityWordTemplate.class.getResourceAsStream(location);
             var input = new ZipInputStream(source);
             var contents = new ByteArrayOutputStream();
             var output = new ZipOutputStream(contents)) {
            for (ZipEntry entry; (entry = input.getNextEntry()) != null;) {
                output.putNextEntry(new ZipEntry(entry.getName()));
                if (entry.getName().equals("word/document.xml") || entry.getName().equals("word/header1.xml"))
                    fillXml(input.readAllBytes(), output, values);
                else input.transferTo(output);
                output.closeEntry();
            }
            output.finish();
            return contents.toByteArray();
        } catch (Exception error) {
            throw new IllegalStateException("活动 Word 模板读取或填充失败", error);
        }
    }

    private static void fillXml(byte[] bytes, OutputStream output, Map<String,Object> values) throws Exception {
        var parser = DocumentBuilderFactory.newInstance();
        parser.setNamespaceAware(true);
        parser.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        parser.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        parser.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
        var document = parser.newDocumentBuilder().parse(new ByteArrayInputStream(bytes));
        fillNode(document.getDocumentElement(), values);
        var transformer = TransformerFactory.newInstance();
        transformer.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        transformer.setAttribute(XMLConstants.ACCESS_EXTERNAL_STYLESHEET, "");
        transformer.newTransformer().transform(new DOMSource(document), new StreamResult(output));
    }

    private static void fillNode(Node node, Map<String,Object> values) {
        if (WORD.equals(node.getNamespaceURI()) && "t".equals(node.getLocalName())) {
            var match = SLOT.matcher(node.getTextContent());
            if (match.matches()) {
                // 保留空格和合法的 Word 文字，忽略用户输入中 XML 1.0 不支持的控制字符。
                String value = (String) values.getOrDefault(match.group(1), "");
                node.setTextContent(value.replaceAll("[^\\x{9}\\x{A}\\x{D}\\x{20}-\\x{D7FF}\\x{E000}-\\x{FFFD}\\x{10000}-\\x{10FFFF}]", ""));
                ((Element)node).setAttributeNS(XMLConstants.XML_NS_URI, "xml:space", "preserve");
            }
            return;
        }
        if (SLOTS.equals(node.getNamespaceURI())) {
            Node parent = node.getParentNode();
            var group = (Block)values.getOrDefault(((Element)node).getAttribute("name"), new Block(List.of()));
            for (var row : group.rows()) {
                var scoped = new java.util.HashMap<>(values);
                scoped.putAll(row);
                for (Node prototype = node.getFirstChild(); prototype != null; prototype = prototype.getNextSibling()) {
                    Node copy = prototype.cloneNode(true);
                    parent.insertBefore(copy, node);
                    fillNode(copy, scoped);
                }
            }
            parent.removeChild(node);
            return;
        }
        for (Node child = node.getFirstChild(); child != null;) {
            Node next = child.getNextSibling();
            fillNode(child, values);
            child = next;
        }
    }
}
