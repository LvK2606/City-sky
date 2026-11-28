# City Sky trên web

## Phân tích dự án

| Thành phần XCity | Vai trò trên web |
| --- | --- |
| `CitySimulation*`, `RoadGraph` | Biên dịch trực tiếp sang WebAssembly. Dùng chung quy tắc đặt công trình, tăng trưởng, việc làm, điện, nước, rác, ngân sách, thuế và mở khóa. |
| `MapGenerator*`, `WorldTerrain` | Tạo ba loại bản đồ 512 × 512 với đúng seed và địa hình của Unity. Trình dựng đọc dữ liệu địa hình dạng nhị phân. |
| `XCityBootstrap*` và các bộ dựng hình Unity | Bản web có giao diện tiếng Việt và trình dựng Three.js riêng. Canvas chỉ dựng các vùng cần hiển thị và cập nhật các ô thay đổi. |
| `CitySave` | Trình duyệt lưu ba ô bằng IndexedDB. Giao diện mở được JSON snapshot và tệp lưu Unity có trường `city`. Có thể tải snapshot về máy. |
| `Assets/Editor/XCityWebBuild.cs` | Hỗ trợ xuất WebGL từ Unity khi có Editor, module WebGL và giấy phép. Bản xuất này có template canvas riêng và đồng bộ bản lưu với IndexedDB. |

Bản production tại [city-sky-gamma.vercel.app](https://city-sky-gamma.vercel.app) dùng C# WebAssembly và Three.js. Các hiệu ứng hình ảnh, mô hình của Unity, phương tiện và người đi bộ dạng hoạt ảnh, âm thanh và hoạt cảnh mở game thuộc bản Unity.

## Chạy và build

```sh
npm ci
npm run build
npm run dev
```

Cần Node.js 20.19 trở lên. Script tự cài .NET SDK 8 nếu máy chưa có. Vercel lấy cấu hình từ `vercel.json`, chạy `npm run build` từ thư mục gốc và phục vụ `dist/`. Trò chơi dùng WebGL 2 và chạy hoàn toàn ở trình duyệt, lưu cục bộ theo địa chỉ trang.

Trên máy tính, dùng chuột phải để kéo bản đồ, cuộn để phóng to hoặc thu nhỏ, và kéo chuột trái để vẽ đường hoặc quét khu. Trên thiết bị cảm ứng, vuốt để di chuyển, chụm hai ngón để thu phóng, chạm để đặt công trình, hoặc chọn hai đầu đường và cầu.

## Xuất bản Unity WebGL

Với Unity 2022.3.47f1 và module WebGL Build Support đã kích hoạt, chạy từ thư mục gốc của repo:

```sh
Unity -batchmode -quit -projectPath "$PWD" -buildTarget WebGL \
  -executeMethod XCity.EditorTools.WebBuild.Export -logFile -
```

Bản xuất nằm ở `build/WebGL`. Kiểm tra `index.html`, `Build/` và các tệp template qua máy chủ HTTP trước khi triển khai. Có thể truyền `-xcityWebOutput /duong-dan/tuyet-doi` để đổi thư mục xuất.
