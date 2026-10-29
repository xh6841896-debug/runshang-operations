package com.runshang.ops.project;

import com.runshang.ops.common.exception.ApiException;
import java.util.*;
import org.springframework.http.HttpStatus;

/** 虚拟目录仅引用既有项目、活动和分类标识；固定层级白名单不接受磁盘路径或 SQL 片段。 */
public record FileFolder(String source,UUID owner,String activity,String category) {
    public static FileFolder parse(String path) {
        if(path.isEmpty())return new FileFolder("",null,"","");
        String[] parts=path.split("/",-1);
        try {
            if(parts.length<2 || parts.length>4 || !Set.of("PROJECT","RESOURCE").contains(parts[0]))throw new IllegalArgumentException();
            UUID owner=UUID.fromString(parts[1]);
            if(parts[0].equals("RESOURCE") && parts.length>2)throw new IllegalArgumentException();
            String activity=parts.length>2?parts[2]:"",category=parts.length>3?parts[3]:"";
            if(!activity.isEmpty() && !activity.equals("project"))UUID.fromString(activity);
            if(!category.isEmpty() && !category.equals("uncategorized"))UUID.fromString(category);
            if(parts.length>2 && activity.isEmpty() || parts.length>3 && category.isEmpty())throw new IllegalArgumentException();
            return new FileFolder(parts[0],owner,activity,category);
        }catch(IllegalArgumentException invalid){throw new ApiException("INVALID_FILE_FOLDER","文件目录无效，请返回上级目录",HttpStatus.BAD_REQUEST);}
    }
    public boolean leaf(){return source.equals("RESOURCE") || !category.isEmpty();}
    public String path(){return owner==null?"":source+"/"+owner+(activity.isEmpty()?"":"/"+activity)+(category.isEmpty()?"":"/"+category);}
}
