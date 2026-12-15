package file

import (
	"fmt"
	"os"
	"path/filepath"
)

// 将数据写入指定路径的文件。
// 如果目录不存在，将会递归创建目录。
// 如果文件不存在，将会创建该文件；如果文件已存在，将会覆盖原有内容。
//
// 入参:
//   - path: 文件路径。
//   - data: 文件数据字节数组。
//
// 出参:
//   - 错误。
func Write(path string, data []byte) error {
	dir := filepath.Dir(path)

	err := os.MkdirAll(dir, os.ModePerm)
	if err != nil {
		return fmt.Errorf("failed to create directory: %w", err)
	}

	file, err := os.Create(path)
	if err != nil {
		return fmt.Errorf("failed to create file: %w", err)
	}
	defer file.Close()

	_, err = file.Write(data)
	if err != nil {
		return fmt.Errorf("failed to write file: %w", err)
	}

	return nil
}

// 与 [Write] 类似，但写入的是字符串内容。
//
// 入参:
//   - path: 文件路径。
//   - content: 文件内容。
//
// 出参:
//   - 错误。
func WriteString(path string, content string) error {
	return Write(path, []byte(content))
}

// WritePrivate 将私密数据写入权限为 0600 的新文件，再替换目标文件。
func WritePrivate(path string, data []byte) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	if info, err := os.Lstat(path); err == nil {
		if !info.Mode().IsRegular() {
			return fmt.Errorf("refusing to replace non-regular file %q", path)
		}
	} else if !os.IsNotExist(err) {
		return err
	}

	file, err := os.CreateTemp(dir, ".certimate-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())

	if _, err := file.Write(data); err != nil {
		file.Close()
		return err
	}
	if err := file.Close(); err != nil {
		return err
	}
	return os.Rename(file.Name(), path)
}
