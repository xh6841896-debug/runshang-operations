/* 直接测试补丁后的静态格式化函数：每种剩余容量均保留结尾 NUL 与哨兵，覆盖原先开括号越界。 */
int main(void) {
    struct { char buf[64]; unsigned char guard[16]; } sample;
    xmlNodePtr node = xmlNewNode(NULL, BAD_CAST "node");
    assert(node != NULL);
    for (int used = 0; used < (int)sizeof(sample.buf); used++) {
        memset(&sample, 'A', sizeof(sample));
        memset(sample.guard, 0x7f, sizeof(sample.guard));
        sample.buf[used] = 0;
        xmlSnprintfElements(sample.buf, sizeof(sample.buf), node, 1);
        assert(memchr(sample.buf, 0, sizeof(sample.buf)) != NULL);
        for (unsigned int i = 0; i < sizeof(sample.guard); i++) assert(sample.guard[i] == 0x7f);
    }
    xmlFreeNode(node);
    return 0;
}
