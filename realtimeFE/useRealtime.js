import { useEffect } from "react";

export default function useRealtime() {

    useEffect(() => {

        const socket = new WebSocket(
            "ws://localhost:8000/ws"
        );

        socket.onopen = () => {
            console.log("Connected");
        };

        socket.onmessage = (event) => {

            const data = JSON.parse(
                event.data
            );

            console.log(data);
        };

        socket.onclose = () => {
            console.log("Disconnected");
        };

        return () => {
            socket.close();
        };

    }, []);
}