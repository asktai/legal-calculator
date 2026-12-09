#!/usr/bin/env python3
"""跨平台 zip 打包（替代 Info-ZIP 的 `zip` 命令，Windows 无 zip）。

用法：
    python3 zip-pack.py --flat <源目录> <输出.zip>      # 目录内容压到包根，不套一层
    python3 zip-pack.py --dir <父目录> <子目录名> <输出.zip>  # 父目录下的子目录作为包顶

行为对齐 Info-ZIP 的 `zip -r -X -q`：
    - 递归、静默；
    - 不存扩展属性（zipfile 本就不生成，与 -X 等价）；
    - 路径分隔统一为 '/'，回包可解。
"""
import os
import sys
import zipfile


def zip_flat(src_dir, out_path):
    """把 src_dir 下的所有条目压到包根（条目名不带 src_dir 前缀）。"""
    with zipfile.ZipFile(out_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        for root, dirs, files in os.walk(src_dir):
            for name in dirs + files:
                full = os.path.join(root, name)
                rel = os.path.relpath(full, src_dir)
                arc = rel.replace(os.sep, '/')
                if os.path.isdir(full):
                    arc += '/'
                zf.write(full, arc)


def zip_dir(parent, dir_name, out_path):
    """把 parent/dir_name 作为包顶压入 out_path（条目名带 dir_name 前缀）。"""
    src = os.path.join(parent, dir_name)
    with zipfile.ZipFile(out_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        for root, dirs, files in os.walk(src):
            for name in dirs + files:
                full = os.path.join(root, name)
                rel = os.path.relpath(full, src)
                arc = (dir_name + '/' + rel.replace(os.sep, '/')) if rel != '.' else dir_name + '/'
                if os.path.isdir(full):
                    arc = (dir_name + '/' + rel.replace(os.sep, '/') + '/') if rel != '.' else dir_name + '/'
                zf.write(full, arc)


def main():
    if len(sys.argv) < 4:
        sys.exit('用法：zip-pack.py --flat <源目录> <输出.zip>  或  --dir <父目录> <子目录名> <输出.zip>')
    mode = sys.argv[1]
    try:
        if mode == '--flat':
            src, out = sys.argv[2], sys.argv[3]
            if os.path.exists(out):
                os.remove(out)
            zip_flat(src, out)
        elif mode == '--dir':
            parent, dir_name, out = sys.argv[2], sys.argv[3], sys.argv[4]
            if os.path.exists(out):
                os.remove(out)
            zip_dir(parent, dir_name, out)
        else:
            sys.exit('未知模式：' + mode)
    except OSError as e:
        sys.exit('zip-pack 失败：%s' % e)
    print('  → %s' % out)


if __name__ == '__main__':
    main()
