// Seeds a LOCAL Hardhat chain with real on-chain activity (campaigns,
// donations, allocations, a claim) so the UI has something to show.
// Every value here is written through real transactions - nothing is mocked.
// Refuses to run against anything other than a local chain.

const { ethers, network } = require("hardhat");
const deployment = require("../src/contract/deployment.json");

const DAY = 24 * 60 * 60;

async function main() {
    const { chainId } = await ethers.provider.getNetwork();
    if (Number(chainId) !== 31337) {
        throw new Error(`Refusing to seed non-local chain ${chainId}`);
    }

    const signers = await ethers.getSigners();
    const [admin, d1, d2, d3, d4, b1, b2, v1] = signers;
    const fund = await ethers.getContractAt("ReliefFund", deployment.address, admin);
    const now = (await ethers.provider.getBlock("latest")).timestamp;
    const eth = (v) => ethers.parseEther(v);

    if ((await fund.campaignCount()) > 0n) {
        console.log("Campaigns already exist - skipping seed.");
        return;
    }

    const campaigns = [
        ["Monsoon flood shelters - Dadu", "Weatherproof family tents, bedding and solar lanterns for households displaced by the August floods along the Indus. Each shelter kit costs about 0.4 ETH and is distributed by local volunteer teams.", "Shelter", "Dadu, Sindh", eth("25"), now + 45 * DAY],
        ["Clean water for Tharparkar", "Hand-pump repairs and household water filters for drought-affected villages. Funds are released to verified village committees after each installation.", "Water", "Tharparkar", eth("12"), now + 60 * DAY],
        ["Earthquake field clinic", "Running a mobile clinic with two doctors, medicine and transport for six weeks in remote mountain valleys.", "Medical", "Upper Chitral", eth("18"), now + 30 * DAY],
        ["Winter food rations", "Monthly dry ration packs (flour, rice, lentils, oil) for families who lost their livelihoods this year.", "Food", "Quetta", eth("8"), now + 20 * DAY],
        ["School rebuilding - Swat", "Rebuilding two flood-damaged primary schools so 300 children can return to class before spring.", "Education", "Swat", eth("30"), now + 90 * DAY],
    ];

    for (const c of campaigns) {
        await (await fund.createCampaign(...c)).wait();
    }
    console.log(`Created ${campaigns.length} campaigns`);

    const gifts = [
        [d1, 0, "4.5"], [d2, 0, "3"], [d3, 0, "6.25"], [d4, 1, "2"],
        [d1, 1, "1.5"], [d2, 2, "5"], [d3, 2, "2.4"], [d4, 3, "3.2"],
        [d1, 3, "1"], [d2, 4, "2.75"], [d3, 0, "1.2"],
    ];
    for (const [who, id, amt] of gifts) {
        await (await fund.connect(who).donateToCampaign(id, { value: eth(amt) })).wait();
    }
    await (await fund.connect(d1).donate({ value: eth("3") })).wait();
    await (await fund.connect(d4).donate({ value: eth("1.5") })).wait();
    console.log("Recorded donations");

    await (await fund.allocateFromCampaign(0, b1.address, eth("4"))).wait();
    await (await fund.allocateFromCampaign(2, b2.address, eth("3"))).wait();
    await (await fund.addVictim(v1.address, eth("1"))).wait();
    await (await fund.connect(b1).claimCampaignFunds(0)).wait();
    console.log("Allocated funds and processed one claim");

    console.log("\nUseful local accounts (Hardhat defaults):");
    console.log("  Admin       ", admin.address, "(account #0)");
    console.log("  Beneficiary ", b2.address, "(account #6, can claim from campaign #2)");
    console.log("  Victim      ", v1.address, "(account #7, can claim from general pool)");
    console.log("Network:", network.name);
}

main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
