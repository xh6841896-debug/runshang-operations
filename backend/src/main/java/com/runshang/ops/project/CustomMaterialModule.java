package com.runshang.ops.project;

import jakarta.validation.constraints.*;
import java.util.*;

/** 自定义模块只组织说明和材料；稳定编号用于关联，改名不移动文件，也不产生额外权限。 */
public record CustomMaterialModule(@NotNull UUID id,@NotBlank @Size(max=100) String name,
        @NotNull @Size(max=1000) String description) {
    public CustomMaterialModule { name=name==null?null:name.trim(); }
    static void validate(List<CustomMaterialModule> modules) {
        Set<UUID> ids=new HashSet<>(); Set<String> names=new HashSet<>();
        for(var module:modules) if(!ids.add(module.id()) || !names.add(module.name().toLowerCase(Locale.ROOT)))
            TemplateCatalogService.fail("CUSTOM_MODULE_DUPLICATE","自定义资料模块的名称和编号不能重复");
    }
}
