#include <new>
#include <cstdint>
#include <cstdio>

// 复验GCC上游CVE-2026-95619回归向量；必须链接待验收镜像的实际libstdc++，不能用编译器自带库替代。
// 巨大分配必须抛出bad_alloc，nothrow版本必须返回空指针；只检查返回结果，不读写分配区。
int main() {
    const std::size_t vectors[][2] = {
        {std::size_t(-9),32},{SIZE_MAX,8},{SIZE_MAX,32},{SIZE_MAX,1024},
        {SIZE_MAX,65536},{SIZE_MAX-1,16},{SIZE_MAX-1025,1024},
        {SIZE_MAX-1024,1024},{SIZE_MAX-65536,65536}
    };
    for (const auto &v : vectors) {
        try {
            auto *p = ::operator new(v[0], std::align_val_t(v[1]));
            ::operator delete(p, std::align_val_t(v[1]));
            std::puts("FAIL: 对齐分配未拒绝巨大请求");
            return 1;
        } catch (const std::bad_alloc &) {}
        auto *p = ::operator new(v[0], std::align_val_t(v[1]), std::nothrow);
        if (p != nullptr) {
            ::operator delete(p, std::align_val_t(v[1]));
            std::puts("FAIL: nothrow对齐分配未拒绝巨大请求");
            return 1;
        }
    }
    std::puts("PASS: 实际libstdc++的9组上游向量、18项分配边界全部通过");
}
