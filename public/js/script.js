const socket = io();
const alertShown = {};

if(navigator.geolocation) {
    navigator.geolocation.watchPosition((position)=>{
        const { latitude, longitude } = position.coords;
        socket.emit("send-location", {latitude, longitude});
    }, 
    (error)=> {
        console.error(error);
    },
    {
        enableHighAccuracy: true,
        timeout: 5000,
        maximumAge: 0
    });
}

const activeUsers = new Set();

const map = L.map("map").setView([0, 0], 16);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors"
}).addTo(map);

function smoothMove(marker, newLatLng) {
    const current = marker.getLatLng();
    const steps = 20;
    let i = 0;

    const latStep = (newLatLng[0] - current.lat) / steps;
    const lngStep = (newLatLng[1] - current.lng) / steps;

    const interval = setInterval(() => {
        i++;
        marker.setLatLng([
            current.lat + latStep * i,
            current.lng + lngStep * i
        ]);

        if (i >= steps) clearInterval(interval);
    }, 50);
}

let userCount = 0;
const userMap = {};
let isFirst = true;
const markers = {};
const paths = {};
const lastPositions = {};
const lastTimes = {};


function calculateDistance(lat1, lng1, lat2, lng2) {
    const R = 6371e3; // meters
    const toRad = (val) => val * Math.PI / 180;

    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);

    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // distance in meters
}


socket.on("receive-location", (data) => {

    const { id, latitude, longitude } = data;

    activeUsers.add(id);
    document.getElementById("userCount").innerText = activeUsers.size;
    const latlng = [latitude, longitude];

    // center ONLY first time
    if (isFirst) {
        map.setView(latlng, 16);
        isFirst = false;
    }

    // marker update
    if (markers[id]) {
        smoothMove(markers[id], latlng);
    } else {
        if (!userMap[id]) {
            userCount++;
            userMap[id] = "User " + userCount;
        }

        markers[id] = L.marker(latlng)
            .addTo(map)
            .bindTooltip(userMap[id] + " | Speed: 0 m/s", { permanent: true });
    }

    // 🔥 SPEED CALCULATION
    if (lastPositions[id]) {
        const prev = lastPositions[id];
        const prevTime = lastTimes[id];

        const distance = calculateDistance(
            prev.lat,
            prev.lng,
            latitude,
            longitude
        );

        const timeDiff = (Date.now() - prevTime) / 1000;

        if (timeDiff > 0) {
            const speed = distance / timeDiff;

            markers[id].setTooltipContent(
                userMap[id] + " | Speed: " + speed.toFixed(2) + " m/s"
            );

            if (speed > 20) {
                if (!alertShown[id]) {
                    alert(userMap[id] + " is overspeeding 🚨");
                    alertShown[id] = true;
                }
            } else {
                alertShown[id] = false;
            }
        }
    }

    // update last position
    lastPositions[id] = { lat: latitude, lng: longitude };
    lastTimes[id] = Date.now();
    
    // 🔥 NEW: path tracking (FINAL)
    if (paths[id]) {
        paths[id].addLatLng(latlng);
    } else {
        paths[id] = L.polyline([latlng], {
            color: "blue"
        }).addTo(map);
    }
});

socket.on("user-disconnected", (id) => {

    activeUsers.delete(id);
    document.getElementById("userCount").innerText = activeUsers.size;
    if (markers[id]) {
        map.removeLayer(markers[id]);
        delete markers[id];
    }

    if (paths[id]) {
        map.removeLayer(paths[id]);
        delete paths[id];
    }
});