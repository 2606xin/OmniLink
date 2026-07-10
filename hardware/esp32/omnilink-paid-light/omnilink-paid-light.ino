/*
  OmniLink ESP32 Paid Light MVP

  Install in Arduino IDE:
  - ESP32 board support package
  - arduinoWebSockets by Markus Sattler

  Demo loop:
  1. ESP32 connects to Wi-Fi.
  2. ESP32 registers itself at ws://<AI_API_HOST>:8787/device/ws.
  3. OmniLink sends command JSON after wallet authorization/payment.
  4. "pulse" blinks the onboard LED and returns an execution ack.
*/

#include <WiFi.h>
#include <WebSocketsClient.h>

const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

const char* API_HOST = "192.168.20.233";
const uint16_t API_PORT = 8787;
const char* DEVICE_ID = "esp32-paid-light-001";

const int LED_PIN = 2;

WebSocketsClient webSocket;
bool ledOn = false;
unsigned long lastHeartbeatAt = 0;

String jsonValue(const String& body, const String& key) {
  String token = "\"" + key + "\":";
  int start = body.indexOf(token);
  if (start < 0) return "";
  start += token.length();

  while (start < body.length() && body[start] == ' ') start++;
  if (start >= body.length()) return "";

  if (body[start] == '"') {
    int valueStart = start + 1;
    int valueEnd = body.indexOf("\"", valueStart);
    if (valueEnd < 0) return "";
    return body.substring(valueStart, valueEnd);
  }

  int valueEnd = body.indexOf(",", start);
  if (valueEnd < 0) valueEnd = body.indexOf("}", start);
  if (valueEnd < 0) return "";
  return body.substring(start, valueEnd);
}

String stateJson() {
  return String("{\"on\":") + (ledOn ? "true" : "false") + ",\"pin\":" + LED_PIN + ",\"rssi\":" + WiFi.RSSI() + "}";
}

void sendHello() {
  String payload = "{";
  payload += "\"type\":\"hello\",";
  payload += "\"deviceId\":\"" + String(DEVICE_ID) + "\",";
  payload += "\"name\":\"ESP32 Paid Light\",";
  payload += "\"deviceType\":\"ESP32 Device\",";
  payload += "\"capabilities\":[\"pulse\",\"turn_on\",\"turn_off\",\"status\"],";
  payload += "\"state\":" + stateJson() + ",";
  payload += "\"rssi\":" + String(WiFi.RSSI());
  payload += "}";
  webSocket.sendTXT(payload);
}

void sendResult(const String& requestId, const String& action, bool ok, const String& error = "") {
  String payload = "{";
  payload += "\"type\":\"result\",";
  payload += "\"requestId\":\"" + requestId + "\",";
  payload += "\"deviceId\":\"" + String(DEVICE_ID) + "\",";
  payload += "\"action\":\"" + action + "\",";
  payload += "\"ok\":" + String(ok ? "true" : "false") + ",";
  payload += "\"state\":" + stateJson();
  if (error.length() > 0) {
    payload += ",\"error\":\"" + error + "\"";
  }
  payload += "}";
  webSocket.sendTXT(payload);
}

void pulseLed() {
  for (int i = 0; i < 3; i++) {
    digitalWrite(LED_PIN, HIGH);
    delay(140);
    digitalWrite(LED_PIN, LOW);
    delay(140);
  }
  ledOn = false;
}

void handleCommand(const String& body) {
  String requestId = jsonValue(body, "requestId");
  String action = jsonValue(body, "action");
  if (requestId.length() == 0) requestId = "missing-request";

  if (action == "pulse") {
    pulseLed();
    sendResult(requestId, action, true);
    return;
  }

  if (action == "turn_on") {
    ledOn = true;
    digitalWrite(LED_PIN, HIGH);
    sendResult(requestId, action, true);
    return;
  }

  if (action == "turn_off") {
    ledOn = false;
    digitalWrite(LED_PIN, LOW);
    sendResult(requestId, action, true);
    return;
  }

  if (action == "status") {
    sendResult(requestId, action, true);
    return;
  }

  sendResult(requestId, action, false, "unknown action");
}

void webSocketEvent(WStype_t type, uint8_t* payload, size_t length) {
  if (type == WStype_CONNECTED) {
    Serial.println("OmniLink gateway connected");
    sendHello();
    return;
  }

  if (type == WStype_DISCONNECTED) {
    Serial.println("OmniLink gateway disconnected");
    return;
  }

  if (type == WStype_TEXT) {
    String body;
    body.reserve(length);
    for (size_t i = 0; i < length; i++) {
      body += (char)payload[i];
    }
    String messageType = jsonValue(body, "type");
    if (messageType == "registered") {
      Serial.println("OmniLink device registered");
    }
    if (messageType == "command") {
      Serial.println("Command: " + body);
      handleCommand(body);
    }
  }
}

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("Wi-Fi IP: ");
  Serial.println(WiFi.localIP());
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  connectWiFi();

  String path = "/device/ws?deviceId=" + String(DEVICE_ID) + "&deviceType=ESP32%20Device&name=ESP32%20Paid%20Light&capabilities=pulse,turn_on,turn_off,status";
  webSocket.begin(API_HOST, API_PORT, path);
  webSocket.onEvent(webSocketEvent);
  webSocket.setReconnectInterval(3000);
}

void loop() {
  webSocket.loop();

  if (millis() - lastHeartbeatAt > 15000) {
    lastHeartbeatAt = millis();
    if (WiFi.status() == WL_CONNECTED) {
      String payload = "{\"type\":\"heartbeat\",\"deviceId\":\"" + String(DEVICE_ID) + "\",\"state\":" + stateJson() + ",\"rssi\":" + String(WiFi.RSSI()) + "}";
      webSocket.sendTXT(payload);
    }
  }
}
