JS_FILE="$(find node_modules/stockfish -type f -name 'stockfish-19-lite-single.js' -print -quit)"

if [ -z "$JS_FILE" ]; then
    echo "ERROR: Stockfish JS file not found."
    exit 1
fi

WASM_FILE="${JS_FILE%.js}.wasm"

if [ ! -f "$WASM_FILE" ]; then
    echo "ERROR: Matching WASM file not found."
    exit 1
fi

mkdir -p vendor

cp "$JS_FILE" vendor/
cp "$WASM_FILE" vendor/

echo "Stockfish successfully copied!"
ls -lh vendor/stockfish-19-lite-single.*