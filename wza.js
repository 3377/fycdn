var serviceId = "org.autojs.autojs6/org.autojs.autojs.core.accessibility.AccessibilityServiceUsher";
var serviceId_file = "./tmp/service_id.txt"
module.exports = {
    WZA
};


function WZA() {
	log("无障碍检测")
    files.createWithDirs(serviceId_file);
    if (auto.isRunning() && auto.service && auto.root) {
        log("无障碍服务，[已启用]");
        // 写serviceId
        writingServiceId();
    } else {
        console.error("无障碍服务，[未启用]");
        // 根据不同的权限，执行响应的重启无障碍服务逻辑

        if (autojs.canWriteSecureSettings()) {
            log("修改安全设置权限，[已启用]");

            restartAccessibilityService();
        }

        if (autojs.isRootAvailable()) {
            log("Root授权，[已授权]");

            restartAccessibilityByRoot();
        }
        if (shizuku.hasPermission() &&
            shizuku.isOperational()) {
            log("Shizuku授权，[已授权]");

            restartAccessibilityByShizuku();
        }

    }

}
//1.读取服务id
function readdingServiceId() {
    if (files.exists(serviceId_file)) {
        serviceId = files.read(serviceId_file, "utf-8");
    }
    // log(serviceId)
    return serviceId;
}

// 2. Root 权限重启无障碍服务
function restartAccessibilityByRoot() {
    if (!autojs.isRootAvailable())
        return;

    readdingServiceId();
    // 获取当前已启用的服务列表
    let enabledServices = shell("su -c 'settings get secure enabled_accessibility_services'", true).result;

    // 移除目标服务（确保彻底关闭）
    let newServices = enabledServices.replace(serviceId, "").replace(/::+/g, ":").replace(/^:|:$/g, "");
    shell(`su -c 'settings put secure enabled_accessibility_services "${newServices}"'`, true);
    sleep(1000); // 等待系统卸载服务

    // 重新追加服务 ID 并激活全局开关
    shell(`su -c 'settings put secure enabled_accessibility_services "${newServices}:${serviceId}"'`, true);
    shell("su -c 'settings put secure accessibility_enabled 1'", true); // 强制开启总开关
}


// 写入服务id
function writingServiceId() {
    let id = getServiceId();
    if (!id) serviceId = id;

    //写入文件
    files.write(serviceId_file, serviceId, "utf-8");
}

// 在已启动无障碍的条件下，查询服务id
function getServiceId() {
    try {
        // Android 8.0+ 标准方式
        if (device.sdkInt >= 26) {
            let am = context.getSystemService("accessibility");
            let services = am.getEnabledAccessibilityServiceList(-1);
            for (let i = 0; i < services.size(); i++) {
                let id = services.get(i).getId();
                if (id.startsWith("org.autojs.autojs6/")) return id;
            }
            return null;
        }

        // Android 7.x 反射调用
        let Settings = android.provider.Settings.Secure;
        let enabledServices = Settings.getString(
            context.getContentResolver(),
            "enabled_accessibility_services"
        );
        let match = enabledServices.match(/org\.autojs\.autojs6\/[\w\.]+/);
        return match ? match[0] : null;
    } catch (e) {
        console.error("查询失败:", e);
        return null;
    }
}
// 2. Shizuku 权限重启无障碍服务
function restartAccessibilityByShizuku() {
    if (!shizuku.hasPermission() ||
        !shizuku.isOperational())
        return;

    readdingServiceId();
    // 获取当前已启用的服务列表
    let enabledServices = shizuku("settings get secure enabled_accessibility_services").result;

    // 移除目标服务 ID
    if (enabledServices.includes(serviceId)) {
        enabledServices = enabledServices.replace(serviceId, "").replace(/::+/g, ":").replace(/^:|:$/g, "");
        shizuku(`settings put secure enabled_accessibility_services "${enabledServices}"`);
        sleep(1000);
    }

    // 避免重复添加
    if (!enabledServices.includes(serviceId)) {
        enabledServices += (enabledServices ? ":" : "") + serviceId;
        shizuku(`settings put secure enabled_accessibility_services "${enabledServices}"`);
    }
    // 强制开启全局开关
    shizuku("settings put secure accessibility_enabled 1");

}

// 2. 修改安全设置权限，重启无障碍服务
function restartAccessibilityService() {
    if (!autojs.canWriteSecureSettings())
        return;

    readdingServiceId();
    const contentResolver = context.getContentResolver();

    // 获取当前启用的服务列表（避免覆盖其他服务[6](@ref)）
    const keyServices = android.provider.Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES;
    const keyEnabled = android.provider.Settings.Secure.ACCESSIBILITY_ENABLED;
    let enabledServices = android.provider.Settings.Secure.getString(contentResolver, keyServices) || "";

    // 移除目标服务（清理残留符号）
    let newServices = enabledServices
        .replace(serviceId, "")
        .replace(/::+/g, ":")
        .replace(/^:|:$/g, "");

    // 先禁用服务（触发系统卸载）
    android.provider.Settings.Secure.putString(contentResolver, keyServices, newServices);
    sleep(1000); // 等待系统生效

    // 重新添加服务并强制开启全局开关
    android.provider.Settings.Secure.putString(contentResolver, keyServices, newServices + ":" + serviceId);
    android.provider.Settings.Secure.putString(contentResolver, keyEnabled, "1");

}
