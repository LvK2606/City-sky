# XCity
XCity — 100% Code-Driven Unity City-Builder for iOS (Cities: Skylines style)

## Bản demo cộng đồng

Đẩy một tag dạng `v0.1.0-demo.2` để chạy cả hai workflow build. Tải các tệp
`XCity-v0.1.0-demo.2.apk` và `XCity-v0.1.0-demo.2-unsigned.ipa` trong phần
Artifacts, rồi đính kèm trực tiếp vào GitHub pre-release của cùng tag. IPA cần
được ký trước khi cài lên iPhone.

Build từ nhánh dùng phiên bản trong Unity và mã commit ngắn, ví dụ
`XCity-v0.1.0-f324ea5.apk`.

## WebGL (City-sky)

Build and verification: [GitHub Actions](https://github.com/LvK2606/City-sky/actions/workflows/build-webgl.yml). See [WebGL port notes](docs/webgl-port.md) for setup, limitations and acceptance gates. Upstream: [XCity](https://github.com/nikvn2105/XCity).

## Native Web (no Unity license)

Active web build: [XCity Native Web](WebNative/README.md). [CI](https://github.com/LvK2606/City-sky/actions/workflows/build-native-web.yml). Legacy Unity WebGL is manual-only. Native web is an initial port, not an APK-equivalent release.
