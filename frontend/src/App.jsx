import Dashboard from "./Pages/Dashboard";
import Inventory from "./Pages/Inventory";
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Sales from "./Pages/Sales";
import AddItem from "./Pages/AddNew_item";
import Reports from "./Pages/Reports";
import DebtRecord from "./Pages/DebtRecord";
import { AuthProvider } from "./Components/AuthContext";
import { Sitting } from "./Pages/Sitting";


const App = () => {

    return (
        <>
            <AuthProvider>
                <BrowserRouter>
                    <Routes>

                        <Route path="/" element={<Dashboard />} />
                        <Route path="/inventory" element={<Inventory />} />
                        <Route path="/sales" element={<Sales />} />
                        <Route path="/add-item" element={<AddItem />} />
                        <Route path="/reports" element={<Reports />} />
                        <Route path="/debt-record" element={<DebtRecord />} />
                        <Route path="/setting" element={<Sitting />} />


                    </Routes>
                </BrowserRouter>
            </AuthProvider>
        </>
    )
}

export default App;