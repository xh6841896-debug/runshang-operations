"""按已解析的 Maven 运行依赖查询公告详情，仅发送包名、版本与公告编号。"""
import concurrent.futures
import json
from pathlib import Path
import urllib.request

evidence = Path(__file__).resolve().parents[1] / "docs" / "测试证据-20261002"
hits = json.loads((evidence / "backend-osv-hits.json").read_text(encoding="utf-8-sig"))
ids = sorted({v["id"] for item in hits for v in item["vulns"]})

def read_advisory(identifier):
    # 固定公开 API，不接受任意网址或发送源码；失败单独记录，不能伪装零漏洞。
    try:
        with urllib.request.urlopen("https://api.osv.dev/v1/vulns/" + identifier, timeout=25) as response:
            return identifier, json.load(response)
    except Exception as error:
        return identifier, {"error": str(error)}

with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    details = dict(pool.map(read_advisory, ids))
(evidence / "backend-osv-advisories.json").write_text(json.dumps(details, ensure_ascii=False, indent=2), encoding="utf-8")
summary = []
for item in hits:
    for vuln in item["vulns"]:
        advisory = details[vuln["id"]]
        summary.append({"package": item["package"], "version": item["version"], "id": vuln["id"],
                        "severity": advisory.get("database_specific", {}).get("severity", "UNKNOWN"),
                        "summary": advisory.get("summary", ""), "withdrawn": advisory.get("withdrawn"),
                        "error": advisory.get("error")})
(evidence / "backend-osv-summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({"packagesQueried": 156, "affectedPackages": len(hits), "uniqueAdvisories": len(ids),
                  "detailErrors": sum("error" in entry for entry in details.values()),
                  "severityOccurrences": {level: sum(row["severity"] == level for row in summary)
                                          for level in sorted({row["severity"] for row in summary})}}, ensure_ascii=False))
