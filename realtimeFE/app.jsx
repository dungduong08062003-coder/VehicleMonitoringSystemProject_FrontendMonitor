import useRealtime from "./useRealtime";

function App() {

    useRealtime();

    return (
        <div>
            Listening Realtime...
        </div>
    );
}

export default App;