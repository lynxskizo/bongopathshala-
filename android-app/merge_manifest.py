#!/usr/bin/env python3
"""Safely merge Focus Shield permissions & native services into Capacitor's generated AndroidManifest.xml
WITHOUT removing MainActivity, FileProvider, launcher intent filters, or app icons."""
import sys
import xml.etree.ElementTree as ET

ANDROID_NS = "http://schemas.android.com/apk/res/android"
ET.register_namespace("android", ANDROID_NS)

PERMISSIONS = [
    "android.permission.INTERNET",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_SPECIAL_USE",
    "android.permission.WAKE_LOCK",
    "android.permission.VIBRATE",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.SCHEDULE_EXACT_ALARM",
    "android.permission.USE_EXACT_ALARM",
    "android.permission.RECEIVE_BOOT_COMPLETED",
    "android.permission.ANSWER_PHONE_CALLS",
    "android.permission.READ_PHONE_STATE",
    "android.permission.REQUEST_INSTALL_PACKAGES",
]


def attr(name: str) -> str:
    return f"{{{ANDROID_NS}}}{name}"


def merge_manifest(path: str) -> None:
    tree = ET.parse(path)
    root = tree.getroot()

    existing_perms = {
        el.attrib.get(attr("name"))
        for el in root.findall("uses-permission")
    }
    for perm in PERMISSIONS:
        if perm not in existing_perms:
            el = ET.Element("uses-permission", {attr("name"): perm})
            root.insert(0, el)

    has_launcher_query = False
    for q in root.findall("queries"):
        for intent in q.findall("intent"):
            actions = [a.attrib.get(attr("name")) for a in intent.findall("action")]
            cats = [c.attrib.get(attr("name")) for c in intent.findall("category")]
            if "android.intent.action.MAIN" in actions and "android.intent.category.LAUNCHER" in cats:
                has_launcher_query = True
    if not has_launcher_query:
        queries_el = ET.Element("queries")
        intent_el = ET.SubElement(queries_el, "intent")
        ET.SubElement(intent_el, "action", {attr("name"): "android.intent.action.MAIN"})
        ET.SubElement(intent_el, "category", {attr("name"): "android.intent.category.LAUNCHER"})
        root.insert(0, queries_el)

    app = root.find("application")
    if app is None:
        raise RuntimeError("No <application> element found in AndroidManifest.xml")

    existing_services = {
        el.attrib.get(attr("name"))
        for el in app.findall("service")
    }
    existing_receivers = {
        el.attrib.get(attr("name"))
        for el in app.findall("receiver")
    }

    vpn_name = ".focusshield.FocusVpnService"
    if vpn_name not in existing_services:
        svc = ET.SubElement(
            app,
            "service",
            {
                attr("name"): vpn_name,
                attr("permission"): "android.permission.BIND_VPN_SERVICE",
                attr("exported"): "false",
                attr("foregroundServiceType"): "specialUse",
            },
        )
        intent_filter = ET.SubElement(svc, "intent-filter")
        ET.SubElement(intent_filter, "action", {attr("name"): "android.net.VpnService"})
        ET.SubElement(
            svc,
            "property",
            {
                attr("name"): "android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE",
                attr("value"): "Focus shield local VPN app blocker",
            },
        )

    call_name = ".focusshield.StudyCallScreeningService"
    if call_name not in existing_services:
        svc = ET.SubElement(
            app,
            "service",
            {
                attr("name"): call_name,
                attr("permission"): "android.permission.BIND_SCREENING_SERVICE",
                attr("exported"): "true",
            },
        )
        intent_filter = ET.SubElement(svc, "intent-filter")
        ET.SubElement(
            intent_filter,
            "action",
            {attr("name"): "android.telecom.CallScreeningService"},
        )

    alarm_name = ".focusshield.AlarmReceiver"
    if alarm_name not in existing_receivers:
        ET.SubElement(
            app,
            "receiver",
            {
                attr("name"): alarm_name,
                attr("exported"): "false",
            },
        )

    ET.indent(tree, space="    ")
    tree.write(path, encoding="utf-8", xml_declaration=True)
    print(f"Merged Focus Shield components cleanly into {path}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: merge_manifest.py <path-to-AndroidManifest.xml>")
    merge_manifest(sys.argv[1])
